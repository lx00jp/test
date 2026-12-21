// C言語 なるほど図解: 各デモは C のコードと同じ計算を JavaScript で行う。
// JavaScript の数値は 8 ビットではないので、& 0xFF で C の uint8_t と同じ範囲に収める。

const $ = id => document.getElementById(id);

function hex(n, digits) {
  return "0x" + n.toString(16).toUpperCase().padStart(digits, "0");
}

// --- 1. ビット操作 --------------------------------------------------------

let leds = 0b00000000;

function renderBits(message) {
  const wrap = $("bit-buttons");
  wrap.innerHTML = "";
  // 左が bit7、右が bit0（2進数の書き方と同じ並び）
  for (let n = 7; n >= 0; n--) {
    const on = (leds >> n) & 1;
    const cell = document.createElement("div");
    cell.className = "bit";
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.on = String(on);
    b.textContent = on;
    b.setAttribute("aria-label", `bit${n} を反転`);
    b.addEventListener("click", () => {
      leds = (leds ^ (1 << n)) & 0xFF;
      renderBits(`leds ^= (1 << ${n});   // bit${n} を ${on ? "OFF" : "ON"}`);
    });
    const label = document.createElement("small");
    label.textContent = `bit${n}\n(1<<${n}=${1 << n})`;
    label.style.whiteSpace = "pre";
    cell.append(b, label);
    wrap.appendChild(cell);
  }
  $("bit-bin").textContent = "0b" + leds.toString(2).padStart(8, "0");
  $("bit-hex").textContent = hex(leds, 2);
  $("bit-dec").textContent = leds;
  $("bit-log").textContent = message || "";
}

$("bit-all-on").addEventListener("click", () => { leds = 0xFF; renderBits("leds = 0xFF;   // 全部 ON"); });
$("bit-all-off").addEventListener("click", () => { leds = 0; renderBits("leds = 0;   // 全部 OFF"); });
$("bit-shift").addEventListener("click", () => {
  const lost = (leds >> 7) & 1;
  leds = (leds << 1) & 0xFF;   // 左にずらすと bit7 ははみ出して消える
  renderBits(`leds <<= 1;   // 全体を左へ。値は 2 倍${lost ? "（はみ出した bit7 は消えた）" : ""}`);
});

renderBits();

// --- 2. ポインタ ----------------------------------------------------------

const BASE = 0x1000;
const INT_SIZE = 4;
const data = [10, 20, 30, 40, 50];
let p = 0;   // data の何番目を指しているか（住所は BASE + p * 4）

function renderPointer(message) {
  const wrap = $("mem-cells");
  wrap.innerHTML = "";
  data.forEach((value, i) => {
    const cell = document.createElement("div");
    cell.className = "cell";
    const marker = document.createElement("div");
    marker.className = "marker";
    marker.innerHTML = i === p ? '<span class="t">p ↓</span>' : "";
    const box = document.createElement("div");
    box.className = "box filled" + (i === p ? " ptr" : "");
    box.textContent = value;
    const name = document.createElement("small");
    name.textContent = `data[${i}]`;
    const addr = document.createElement("small");
    addr.textContent = hex(BASE + i * INT_SIZE, 4);
    cell.append(marker, box, name, addr);
    wrap.appendChild(cell);
  });
  $("ptr-addr").textContent = hex(BASE + p * INT_SIZE, 4);
  $("ptr-val").textContent = data[p];
  $("ptr-idx").textContent = p;
  $("ptr-log").textContent = message || "";
}

$("ptr-inc").addEventListener("click", () => {
  if (p === data.length - 1) {
    renderPointer("これ以上進むと配列の外です。C では止めてくれないので、自分で範囲を確かめます。");
    return;
  }
  p++;
  renderPointer(`p++;   // 住所が ${hex(BASE + (p - 1) * INT_SIZE, 4)} → ${hex(BASE + p * INT_SIZE, 4)}（+4）`);
});

$("ptr-dec").addEventListener("click", () => {
  if (p === 0) {
    renderPointer("data[0] より前は配列の外です。");
    return;
  }
  p--;
  renderPointer(`p--;   // 住所が 4 戻る`);
});

$("ptr-write").addEventListener("click", () => {
  const v = Math.trunc(Number($("ptr-input").value));
  if (!Number.isFinite(v)) return;
  data[p] = v;
  renderPointer(`*p = ${v};   // 住所 ${hex(BASE + p * INT_SIZE, 4)} に書く → data[${p}] が変わった`);
});

renderPointer();

// --- 3. リングバッファ ----------------------------------------------------

const SIZE = 8;
const ring = new Array(SIZE).fill(null);
let head = 0;
let tail = 0;
let nextValue = 1;   // push で入れる値（受信データの代わり）

function renderRing(message) {
  const wrap = $("ring-cells");
  wrap.innerHTML = "";
  for (let i = 0; i < SIZE; i++) {
    // i 番目のマスにデータがあるか: tail から head の手前までに含まれるか
    const used = ring[i] !== null;
    const cell = document.createElement("div");
    cell.className = "cell";
    const marker = document.createElement("div");
    marker.className = "marker";
    const labels = [];
    if ((head & (SIZE - 1)) === i) labels.push('<span class="h">H</span>');
    if ((tail & (SIZE - 1)) === i) labels.push('<span class="t">T</span>');
    marker.innerHTML = labels.join(" ");
    const box = document.createElement("div");
    box.className = "box" + (used ? " filled" : "");
    box.textContent = used ? ring[i] : "";
    const idx = document.createElement("small");
    idx.textContent = `buf[${i}]`;
    cell.append(marker, box, idx);
    wrap.appendChild(cell);
  }
  $("ring-head").textContent = head;
  $("ring-tail").textContent = tail;
  $("ring-count").textContent = head - tail;
  $("ring-log").textContent = message || "";
}

$("ring-push").addEventListener("click", () => {
  if (head - tail === SIZE) {
    renderRing("満杯なので false を返して捨てます（古いデータは上書きしない）");
    return;
  }
  const index = head & (SIZE - 1);
  ring[index] = nextValue;
  renderRing(`push(${nextValue});   // buf[${head} & 7] = buf[${index}] に書いて head = ${head + 1}`);
  head++;
  nextValue = nextValue % 99 + 1;
  // メッセージ表示のあとで head を進めたので、数字を最新にするためもう一度描く
  renderRing($("ring-log").textContent);
});

$("ring-pop").addEventListener("click", () => {
  if (head === tail) {
    renderRing("空なので false を返します");
    return;
  }
  const index = tail & (SIZE - 1);
  const value = ring[index];
  ring[index] = null;   // 本物の C では消さない。見やすさのため空欄にしている
  tail++;
  renderRing(`pop → ${value}   // buf[${tail - 1} & 7] = buf[${index}] から読んで tail = ${tail}`);
});

$("ring-reset").addEventListener("click", () => {
  ring.fill(null);
  head = tail = 0;
  nextValue = 1;
  renderRing("head = tail = 0;");
});

renderRing();
