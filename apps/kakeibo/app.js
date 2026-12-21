// 家計簿アプリ
// 金額は「円の整数」で持つ。小数を使わないので計算誤差が出ない。

const STORAGE_KEY = "portfolio-kakeibo-v1";

const CATEGORIES = {
  expense: ["食費", "日用品", "交通", "住居", "通信", "趣味", "その他"],
  income: ["給与", "副業", "その他"],
};

// 円グラフの色。カテゴリの並び順と対応させる
const COLORS = ["#2b59c3", "#e67e22", "#16a085", "#8e44ad", "#c0392b", "#f1c40f", "#7f8c8d"];

// --- データ ---------------------------------------------------------------

let entries = load();             // [{ id, date: "YYYY-MM-DD", kind, category, amount, memo }]
let currentMonth = todayString().slice(0, 7);   // "YYYY-MM"

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

// toISOString は UTC になり日本時間の朝に前日になるので、ローカル時刻から組み立てる
function todayString() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function shiftMonth(month, diff) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + diff, 1);      // Date が年の繰り上がりを処理してくれる
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function entriesOfMonth(month) {
  return entries
    .filter(e => e.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));
}

function sumBy(list, kind) {
  return list.filter(e => e.kind === kind).reduce((total, e) => total + e.amount, 0);
}

// 支出をカテゴリごとに合計する: [{ category, amount }]（金額の大きい順）
function expenseByCategory(list) {
  const totals = {};
  for (const e of list) {
    if (e.kind !== "expense") continue;
    totals[e.category] = (totals[e.category] || 0) + e.amount;
  }
  return Object.entries(totals)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

function yen(n) {
  return n.toLocaleString("ja-JP") + " 円";
}

// --- 円グラフ（ライブラリなし） ------------------------------------------

function drawPie(canvas, slices) {
  const ctx = canvas.getContext("2d");
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r = Math.min(cx, cy) - 4;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const total = slices.reduce((t, s) => t + s.amount, 0);
  if (total === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#2a3142";
    ctx.fill();
    return;
  }

  // 12 時の位置から時計回りに、金額の割合だけ扇形を描く
  let start = -Math.PI / 2;
  slices.forEach((s, i) => {
    const angle = (s.amount / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, start + angle);
    ctx.closePath();
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.fill();
    start += angle;
  });

  // 中央をくり抜いてドーナツ型にする
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = "#0e121c";   // パネルの色と同じにしてくり抜いたように見せる
  ctx.fill();
}

// --- CSV ------------------------------------------------------------------

// カンマや改行、" を含む値は " で囲み、中の " は "" にする（RFC 4180）
function csvCell(value) {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(month) {
  const header = ["日付", "種別", "カテゴリ", "金額", "メモ"];
  const lines = [header.join(",")];
  for (const e of entriesOfMonth(month)) {
    const kind = e.kind === "income" ? "収入" : "支出";
    lines.push([e.date, kind, e.category, e.amount, e.memo].map(csvCell).join(","));
  }
  // 先頭の BOM で Excel が UTF-8 と認識する
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `kakeibo-${month}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// --- 画面 -----------------------------------------------------------------

const $ = id => document.getElementById(id);

function fillCategories() {
  const kind = $("kind").value;
  $("category").innerHTML = "";
  for (const name of CATEGORIES[kind]) {
    const opt = document.createElement("option");
    opt.value = opt.textContent = name;
    $("category").appendChild(opt);
  }
}

function render() {
  const list = entriesOfMonth(currentMonth);
  const [y, m] = currentMonth.split("-");
  $("month-label").textContent = `${y}年${Number(m)}月`;

  const income = sumBy(list, "income");
  const expense = sumBy(list, "expense");
  $("total-income").textContent = yen(income);
  $("total-expense").textContent = yen(expense);
  $("total-balance").textContent = yen(income - expense);

  const slices = expenseByCategory(list);
  drawPie($("chart"), slices);
  $("legend").innerHTML = "";
  const totalExpense = expense || 1;   // 0 で割らない
  slices.forEach((s, i) => {
    const li = document.createElement("li");
    const swatch = document.createElement("i");
    swatch.style.background = COLORS[i % COLORS.length];
    const pct = Math.round((s.amount / totalExpense) * 100);
    li.append(swatch, `${s.category}  ${yen(s.amount)}（${pct}%）`);
    $("legend").appendChild(li);
  });
  if (slices.length === 0) $("legend").textContent = "この月の支出はまだありません";

  $("rows").innerHTML = "";
  for (const e of list) {
    const tr = document.createElement("tr");
    const cells = [e.date.slice(5).replace("-", "/"), e.category, e.memo];
    for (const text of cells) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    }
    const amount = document.createElement("td");
    amount.className = "num " + e.kind;
    amount.textContent = (e.kind === "income" ? "+" : "-") + yen(e.amount);

    const action = document.createElement("td");
    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "削除";
    del.addEventListener("click", () => {
      entries = entries.filter(x => x.id !== e.id);
      save();
      render();
    });
    action.appendChild(del);

    tr.append(amount, action);
    $("rows").appendChild(tr);
  }
}

$("entry-form").addEventListener("submit", event => {
  event.preventDefault();
  const amount = Number($("amount").value);
  if (!Number.isInteger(amount) || amount <= 0) {
    $("error").textContent = "金額は 1 以上の整数で入力してください";
    return;
  }
  $("error").textContent = "";

  const date = $("date").value;
  entries.push({
    id: Date.now(),
    date: date,
    kind: $("kind").value,
    category: $("category").value,
    amount: amount,
    memo: $("memo").value.trim(),
  });
  save();

  currentMonth = date.slice(0, 7);   // 入力した月を表示する
  $("amount").value = "";
  $("memo").value = "";
  render();
});

$("kind").addEventListener("change", fillCategories);
$("prev").addEventListener("click", () => { currentMonth = shiftMonth(currentMonth, -1); render(); });
$("next").addEventListener("click", () => { currentMonth = shiftMonth(currentMonth, 1); render(); });
$("export").addEventListener("click", () => exportCsv(currentMonth));

$("date").value = todayString();
fillCategories();
render();
