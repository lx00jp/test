// えがお便の画面まわり（どの画面を出すか・書く・封をする・開ける）
// 方針:
//   - 画面は 1 枚の HTML の中で切り替える。どの画面かは URL の # 以降で決まる（#write / #sealed / #demo / #L…）。
//   - 手紙の中身・カメラの映像・写真を、このファイルから外（サーバー）へ出す処理は 1 つもない。
//   - 表情の判定そのものは keys.js、AI とカメラは face.js が受け持つ。ここは「つなぐ」だけ。

import { LIMITS, LetterError, encodeLetter, decodeLetter, normalizeLetter } from "./codec.js";
import { KEYS, WINKS_NEEDED, keyByCode, Unlocker, judgeStill, smileType, smileScore } from "./keys.js";
import { DICT, LANGS, t, applyI18n, getLang, setLang, formatDate } from "./i18n.js";
import * as face from "./face.js";
import { confetti, armSound, chime, buzz } from "./fx.js";
import { appBase, letterUrl, inAppBrowser, lineShareUrl, xShareUrl, canShare, shareLink, copyText, shareImage, saveImage } from "./share.js";
import { resultCard, polaroid, qrCard, drawQr } from "./card.js";

// 便せんの番号は手紙のリンクに書き込む。並べ替えると昔のリンクの見た目が変わるので、追加は末尾にだけ行う
const THEMES = ["kinari", "sakura", "sora", "yozora", "shogatsu", "xmas"];
const TEMPLATES = ["birthday", "thanks", "sorry", "love", "cheer", "rest", "xmas", "newyear"];
const TEMPLATE_THEME = { love: 1, newyear: 4, xmas: 5 };   // 例文を選んだとき、いっしょに切り替える便せん
const METER_KEYS = new Set(["smile", "laugh", "two"]);     // 「えがお度」を出す鍵
const CONFETTI = ["#d9442f", "#f2a65a", "#f7d070", "#7fc8a9", "#6fa8dc", "#f4a4b8"];
const RING = 2 * Math.PI * 94;   // 丸いゲージの円周（SVG の半径 94 に合わせる）
const HOLD_MS = 5000;            // 長押しで開けるときの長さ（style.css の .hold と同じにする）
const VIEWS = ["home", "write", "sealed", "envelope", "unlock", "letter", "error"];

const $ = id => document.getElementById(id);

// ===== 小さな道具 ============================================================

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// 同じ文言を何度も書きこまない（読み上げソフトが同じ文を繰り返し読むのを防ぐ）
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// 文言のキーを要素に覚えさせておく。言語を切り替えたとき applyI18n() がまとめて差し替える
function setT(node, key) {
  node.dataset.t = key;
  node.textContent = t(key);
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// このタブを閉じるまでの保存場所（書きかけの手紙と、封をしたリンク）
const session = {
  read(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 保存できなくても、画面を開いているあいだはそのまま動く
    }
  },
};

let toastTimer = 0;
function toast(text, ms = 2200) {
  const box = $("toast");
  box.textContent = text;
  box.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("on"), ms);
}

// 画像の保存・共有のあとに呼ぶ。アプリの中のブラウザは、ダウンロードを何も言わずに捨てることがある。
// 成功したかどうかはページから分からないので、そういうブラウザでは開き直し方を伝えておく。
// note: シートの中から呼ぶときの、案内を書く場所（シートはいちばん手前に出るので、ひとこと通知は後ろに隠れてしまう）
function afterImage(result, note) {
  if (result !== "downloaded" || !inAppBrowser()) return;
  if (note) setT(note, "save.inapp");
  else toast(t("save.inapp"), 6000);
}

function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
}

function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}

function makeEnvelope(host, emoji) {
  host.replaceChildren($("tpl-envelope").content.cloneNode(true));
  host.querySelector(".seal span").textContent = emoji;
  return host.querySelector(".env");
}

function setTheme(node, index) {
  for (const name of THEMES) node.classList.remove("theme-" + name);
  node.classList.add("theme-" + (THEMES[index] || THEMES[0]));   // 知らない番号は「生成り」にする
}

// 便せんに宛名・本文・差出人を入れる。必ず textContent で入れる（手紙の中の HTML は、ただの文字として出る）
function fillPaper(paper, letter, placeholder) {
  const to = paper.querySelector(".paper-to"), msg = paper.querySelector(".paper-msg"), from = paper.querySelector(".paper-from");
  to.hidden = !letter.to;
  to.textContent = letter.to ? t("let.to", { to: letter.to }) : "";
  msg.textContent = letter.msg || placeholder || "";
  msg.classList.toggle("placeholder", !letter.msg);
  from.hidden = !letter.from;
  from.textContent = letter.from ? t("let.from", { from: letter.from }) : "";
}

// クリスマス前はクリスマス、年末年始はお正月の便せんを、最初から選んでおく
function seasonalTheme(now = new Date()) {
  const month = now.getMonth() + 1, day = now.getDate();
  if (month === 12 && day <= 25) return 5;
  if ((month === 12 && day >= 26) || (month === 1 && day <= 7)) return 4;
  return 0;
}

// ===== 状態 ==================================================================

let view = "";                 // いま出している画面
let draft = loadDraft();       // 書きかけの手紙
let sealed = session.read("egao-sealed");   // 最後に封をした手紙（リンクの # 以降の文字列）
if (typeof sealed !== "string") sealed = null;
let current = null;            // いま開けようとしている手紙 { letter, id, mode }。mode は "received" / "own" / "demo"
const opened = new Map();      // この画面のあいだに開けた手紙。id → { via, stats, photo }
let errorCode = "broken";

function freshDraft(keep) {
  return { to: "", from: "", msg: "", key: 0, theme: seasonalTheme(), ...keep };
}

function loadDraft() {
  const saved = session.read("egao-draft"), d = freshDraft();
  if (saved && typeof saved === "object") {
    for (const name of ["to", "from", "msg"]) if (typeof saved[name] === "string") d[name] = saved[name];
    if (KEYS.some(k => k.code === saved.key)) d.key = saved.key;
    if (THEMES[saved.theme]) d.theme = saved.theme;
  }
  return d;
}

const saveDraft = () => session.write("egao-draft", draft);

function demoLetter() {
  return normalizeLetter({ key: 0, theme: seasonalTheme(), to: t("demo.to"), from: t("demo.from"), msg: t("demo.msg"), date: new Date() });
}

// ===== 画面の切り替え ========================================================

let firstShow = true;

function show(name) {
  view = name;
  for (const v of VIEWS) $("v-" + v).hidden = v !== name;
  $("l-opening").hidden = true;   // 開封の演出の途中で別の画面へ移っても、幕が残らないようにする
  document.body.dataset.view = name;
  window.scrollTo(0, 0);
  // 画面が変わったことが読み上げソフトにも伝わるように、見出しへフォーカスを移す（最初の表示では動かさない）
  if (!firstShow) {
    const heading = $("v-" + name).querySelector("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  firstShow = false;
}

function go(hash) {
  if (hash === location.hash.slice(1)) return route();
  if (hash) location.hash = hash;   // hashchange が起きて route() が呼ばれる
  else {
    // # を空にするだけだと URL の末尾に「#」が残るので、履歴に # なしの URL を積む
    history.pushState(null, "", location.pathname + location.search);
    route();
  }
}

// メッセージアプリは、リンクのすぐ後ろの「。」や「)」をリンクに含めたり、「?fbclid=…」を足したりすることがある。
// 手紙として使える文字の並びだけを取り出す。
function letterPart(hash) {
  let text = hash;
  try {
    text = decodeURIComponent(hash);
  } catch {
    // % の並びがおかしいときは、そのまま調べる
  }
  const found = /^L[A-Za-z0-9_-]{13,}/.exec(text);
  return found ? found[0] : null;
}

function route() {
  stopUnlock();
  closeDialog($("alt"));
  closeDialog($("qr"));
  const hash = location.hash.slice(1);
  if (!hash) return showHome();
  if (hash === "write") return showWrite();
  if (hash === "sealed") return showSealed();
  if (hash === "demo") return showEnvelope(demoLetter(), "demo", "demo");
  const part = letterPart(hash);
  if (!part) return showHome();
  let letter;
  try {
    letter = decodeLetter(part);
  } catch (e) {
    return showError(e instanceof LetterError ? e.code : "broken");
  }
  showEnvelope(letter, part, part === sealed ? "own" : "received");
}

function repaint() {
  applyI18n();
  document.title = t("brand") + (getLang() === "ja" ? "｜" : " | ") + t("tagline");
  if (current?.mode === "demo") current.letter = demoLetter();
  PAINT[view]?.();
}

// ===== トップ ================================================================

function showHome() {
  show("home");
  paintHome();
}

function paintHome() {
  $("home-keys").replaceChildren(...KEYS.map(k => {
    const li = el("li", "key-card");
    li.append(el("span", "key-emoji", k.emoji), el("b", "key-name", t(`key.${k.id}.name`)), el("span", "key-short", t(`key.${k.id}.short`)));
    return li;
  }));
}

// トップの封筒は、封ろうの絵文字を順に替えて「鍵がいくつもある」ことを見せる
function startHeroSeal() {
  makeEnvelope($("hero-env"), KEYS[0].emoji);
  $("hero-env").classList.add("float");
  if (reducedMotion()) return;
  let i = 0;
  setInterval(() => {
    if (view !== "home" || document.hidden) return;
    i = (i + 1) % KEYS.length;
    const seal = $("hero-env").querySelector(".seal");
    seal.firstElementChild.textContent = KEYS[i].emoji;
    seal.classList.remove("pop");
    void seal.offsetWidth;   // いったん描き直させて、同じアニメーションをもう一度走らせる
    seal.classList.add("pop");
  }, 2200);
}

// ===== 書く ==================================================================

function showWrite() {
  show("write");
  paintWrite();
}

// 季節の例文を先頭に出す
function templateOrder() {
  const season = { 5: "xmas", 4: "newyear" }[seasonalTheme()];
  return season ? [season, ...TEMPLATES.filter(id => id !== season)] : TEMPLATES;
}

function isTemplateText(text) {
  return LANGS.some(lang => TEMPLATES.some(id => DICT[lang][`tpl.${id}.text`] === text));
}

// 例文を本文に入れる。自分で書いた文章があるときは、消してよいか先にたずねる
function applyTemplate(id, ask) {
  const now = draft.msg.trim();
  if (now && !isTemplateText(now)) {
    if (!ask || !window.confirm(t("write.replace"))) return false;
  }
  draft.msg = t(`tpl.${id}.text`);
  if (id in TEMPLATE_THEME) draft.theme = TEMPLATE_THEME[id];
  saveDraft();
  return true;
}

function choice(className, name, value, checked, parts) {
  const label = el("label", className + (checked ? " on" : ""));
  const input = el("input");
  input.type = "radio";
  input.name = name;
  input.value = String(value);
  input.checked = checked;
  label.append(input, ...parts);
  return label;
}

function paintWrite() {
  $("w-tpls").replaceChildren(...templateOrder().map(id => {
    const chip = el("button", "chip", t(`tpl.${id}.label`));
    chip.type = "button";
    chip.dataset.tpl = id;
    return chip;
  }));
  $("w-keys").replaceChildren(...KEYS.map(k => choice("key-opt", "key", k.code, draft.key === k.code, [
    el("span", "key-emoji", k.emoji), el("b", "key-name", t(`key.${k.id}.name`)), el("span", "key-short", t(`key.${k.id}.short`)),
  ])));
  $("w-themes").replaceChildren(...THEMES.map((name, i) => choice("theme-opt", "theme", i, draft.theme === i, [
    el("span", "swatch theme-" + name), el("span", "", t("theme." + i)),
  ])));
  $("w-to").value = draft.to;
  $("w-msg").value = draft.msg;
  $("w-from").value = draft.from;
  $("w-error").textContent = "";
  paintDraft();
}

// 入力のたびに変わるところ（文字数・選択中の枠・できあがり）
function paintDraft() {
  const count = $("w-count"), length = $("w-msg").value.length;
  count.textContent = `${length} / ${LIMITS.msg}`;
  count.classList.toggle("near", length >= LIMITS.msg - 20);
  for (const label of document.querySelectorAll(".key-opt, .theme-opt")) label.classList.toggle("on", label.firstElementChild.checked);
  const preview = $("w-preview");
  setTheme(preview, draft.theme);
  fillPaper(preview, normalizeLetter(draft), t("write.msgPh"));
}

function readForm() {
  const form = $("w-form");
  draft.to = $("w-to").value;
  draft.msg = $("w-msg").value;
  draft.from = $("w-from").value;
  draft.key = Number(form.elements.namedItem("key").value) || 0;
  draft.theme = Number(form.elements.namedItem("theme").value) || 0;
  saveDraft();
}

function seal() {
  readForm();
  let hash;
  try {
    hash = encodeLetter({ ...draft, date: new Date() });
  } catch {
    $("w-error").textContent = t("write.empty");   // 本文が空のときだけ、ここに来る
    $("w-msg").focus();
    return;
  }
  sealed = hash;
  session.write("egao-sealed", hash);
  go("sealed");
}

// ===== 封ができた ============================================================

let qrCanvas = null;   // 保存用の QR カード（Promise）。押してから作ると共有メニューが出せない端末があるので、先に作りはじめる

function showSealed() {
  try {
    decodeLetter(sealed);
  } catch {
    // 封をした手紙がない（このページを直接開いた、など）。書く画面へ
    sealed = null;
    history.replaceState(null, "", location.pathname + location.search + "#write");
    return showWrite();
  }
  show("sealed");
  paintSealed();
}

function sealedInfo() {
  const letter = decodeLetter(sealed), key = keyByCode(letter.key);
  return { letter, key, url: letterUrl(sealed), cond: t(`key.${key.id}.cond`) };
}

function paintSealed() {
  const { letter, key, url, cond } = sealedInfo();
  makeEnvelope($("s-env"), key.emoji);
  $("s-lead").textContent = t("sealed.lead", { cond });
  $("s-link").value = url;
  $("s-line").href = lineShareUrl(shareText(letter, cond), url);
  $("s-x").href = xShareUrl(t("share.x", { cond }), url);
  $("s-share").hidden = !canShare();
}

// 相手に送るメッセージの文面
function shareText(letter, cond) {
  return letter.from ? t("share.toFrom", { from: letter.from, cond }) : t("share.to", { cond });
}

async function openQr() {
  const { key, url, cond } = sealedInfo();
  let qr;
  try {
    const { qrcode } = await import("../vendor/qrcode/qrcode.mjs");
    // 0 = 入る中でいちばん小さいサイズを自動で選ぶ。長い手紙は、誤り訂正を弱めて（L）細かくなりすぎないようにする
    qr = qrcode(0, url.length > 300 ? "L" : "M");
    qr.addData(url, "Byte");
    qr.make();
  } catch (e) {
    console.warn(e);
    return;
  }
  drawQr($("qr-canvas"), qr);
  $("qr-caption").textContent = t("qr.caption", { cond });
  $("qr-note").hidden = qr.getModuleCount() <= 73;   // 73 マスを超えると、小さく印刷したときに読み取りにくい
  $("qr-status").textContent = "";
  delete $("qr-status").dataset.t;
  openDialog($("qr"));
  qrCanvas = qrCard(qr, { emoji: key.emoji, caption: t("qr.caption", { cond }), scan: t("qr.scan"), brand: t("brand"), foot: t("card.foot") }).catch(() => null);
}

// ===== 届いた ================================================================

let prefetchTimer = 0;

function showEnvelope(letter, id, mode) {
  current = { letter, id, mode };
  // 受け取った手紙を一度開けたあとは、返事を書いて戻ってきたときなどに、もう一度笑わなくても読める
  if (mode === "received" && opened.has(id)) return showLetter(false);
  show("envelope");
  paintEnvelope();
  // 開けるボタンを押してから待たせないように、AI を先に読み込み始める（通信量を節約する設定の人は除く）
  clearTimeout(prefetchTimer);
  if (!navigator.connection?.saveData) prefetchTimer = setTimeout(() => face.load(onAiProgress).catch(() => {}), 1200);
}

function paintEnvelope() {
  const { letter, mode } = current, key = keyByCode(letter.key);
  makeEnvelope($("e-env"), key.emoji);
  const pill = $("e-demo");
  pill.hidden = mode === "received";
  setT(pill, mode === "own" ? "env.own" : "env.demo");
  $("e-title").textContent = letter.to ? t("env.titleTo", { to: letter.to }) : t("env.title");
  $("e-from").hidden = !letter.from;
  $("e-from").textContent = letter.from ? t("env.from", { from: letter.from }) : "";
  $("e-emoji").textContent = key.emoji;
  $("e-key").textContent = t("env.key", { key: t(`key.${key.id}.name`) });
  $("e-how").textContent = t(`key.${key.id}.how`);
  $("e-date").textContent = t("env.date", { date: formatDate(letter.date) });
}

function backToEnvelope() {
  stopUnlock();
  if (!current) return;
  show("envelope");
  paintEnvelope();
}

// ===== 開ける（カメラ） ======================================================

let unlockRun = 0;      // 開封の通し番号。やめるたびに進むので、途中で待っていた古い処理は自分で気づいて止まる
let stopWatch = null;   // 映像の読み取りを止める関数
let cameraOn = false;
let soundOn = false;
try {
  soundOn = localStorage.getItem("egao-sound") === "1";
} catch {
  // 設定を覚えておけない環境では、毎回オフから始まる
}

function onAiProgress(p) {
  $("u-load-fill").style.width = Math.round(p * 100) + "%";
}

function stopUnlock() {
  unlockRun++;
  stopWatch?.();
  stopWatch = null;
  cameraOn = false;
  face.closeCamera($("u-video"));
}

function paintUnlock() {
  const key = keyByCode(current.letter.key);
  $("u-emoji").textContent = key.emoji;
  $("u-how").textContent = t(`key.${key.id}.how`);
  $("u-tip").textContent = t(`key.${key.id}.tip`);   // うまく読み取ってもらうコツ（小さい字）
}

function setLoading(on) {
  $("u-load").hidden = !on;
  $("u-load-note").hidden = !on;
}

async function startUnlock() {
  if (!current) return;
  stopUnlock();
  const run = unlockRun, key = keyByCode(current.letter.key), video = $("u-video");
  if (soundOn) armSound();   // 音は、タップの中で準備しておかないと鳴らせない

  show("unlock");
  paintUnlock();
  $("u-ring").style.strokeDashoffset = String(RING);
  $("u-mirror").classList.remove("good");
  $("u-meter").hidden = !METER_KEYS.has(key.id);
  $("u-meter-fill").style.width = "0%";
  $("u-meter-val").textContent = "0";
  $("u-dots").hidden = key.id !== "wink";
  $("u-dots").replaceChildren(...Array.from({ length: WINKS_NEEDED }, () => el("i")));
  setLoading(false);
  setText($("u-status"), t("un.camera"));

  // カメラの許可を待つあいだに、AI の読み込みも進めておく
  const ai = face.load(onAiProgress).then(() => true, e => {
    console.warn(e);
    return false;
  });

  try {
    await face.openCamera(video);
  } catch (e) {
    // 許可を待っているあいだに「やめる」が押されたときは、何もしない（カメラは face.js が閉じている）
    if (run !== unlockRun) return;
    backToEnvelope();
    openAlt(e instanceof face.CameraError ? e.code : "failed");
    return;
  }
  if (run !== unlockRun) return;
  cameraOn = true;

  if (face.isReady()) setText($("u-status"), "");
  else {
    setText($("u-status"), t("un.loading"));
    setLoading(true);
  }
  const ok = await ai;
  if (run !== unlockRun) return;
  setLoading(false);
  if (!ok) {
    backToEnvelope();
    openAlt("aiFail");
    return;
  }
  setText($("u-status"), "");

  const unlocker = new Unlocker(key.id);
  let stop;
  try {
    // 「ふたりで」は 3 人まで探す。後ろに別の人が映っていても、大きい顔のふたりで判定できるようにするため
    stop = await face.watch(video, key.id === "two" ? 3 : 1, (faces, dt) => {
      if (run !== unlockRun) return;
      const state = unlocker.update(faces, dt);
      paintGauge(key, state, faces);
      if (state.done) finishUnlock("camera", unlocker.stats, grabSnapshot(video));
    }, () => {
      // AI が途中で動かなくなった。止まった画面のまま待たせずに、ほかの開け方を見せる
      if (run !== unlockRun) return;
      backToEnvelope();
      openAlt("aiBroken");
    });
  } catch (e) {
    console.warn(e);
    if (run === unlockRun) {
      backToEnvelope();
      openAlt("aiFail");
    }
    return;
  }
  if (run !== unlockRun) return stop();
  stopWatch = stop;
}

function paintGauge(key, state, faces) {
  $("u-ring").style.strokeDashoffset = (RING * (1 - state.progress)).toFixed(1);
  $("u-mirror").classList.toggle("good", state.hint === "good" || state.done);

  let status = "";
  if (state.hint === "noFace" || state.hint === "closer" || state.hint === "needTwo") status = t("un." + state.hint);
  else if (key.id === "wink") status = t("un.winks", { n: state.winks, max: WINKS_NEEDED });
  else if (state.hint === "good") status = t("un.good");
  setText($("u-status"), status);

  if (key.id === "wink") Array.from($("u-dots").children).forEach((dot, i) => dot.classList.toggle("on", i < state.winks));
  if (METER_KEYS.has(key.id)) {
    let smile = faces[0]?.smile || 0;
    if (key.id === "two") smile = faces.length >= 2 ? Math.min(faces[0].smile, faces[1].smile) : 0;
    const percent = Math.round(Math.min(1, smile) * 100);
    $("u-meter-fill").style.width = percent + "%";
    setText($("u-meter-val"), String(percent));
  }
}

// 開いた瞬間の 1 コマを、鏡と同じ向きの正方形で切り出す。この画像はメモリの中にだけ置き、どこにも送らない
function grabSnapshot(video) {
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return null;
  const side = Math.min(w, h), canvas = el("canvas");
  canvas.width = canvas.height = 800;
  const ctx = canvas.getContext("2d");
  ctx.translate(800, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 800, 800);
  return canvas;
}

// via: "camera" カメラで / "photo" 写真で / "hold" 長押しで
function finishUnlock(via, stats, photo) {
  if (!current) return;
  stopUnlock();
  closeDialog($("alt"));
  opened.set(current.id, { via, stats, photo: photo || null });
  buzz([30, 50, 120]);
  if (soundOn) chime();
  showLetter(true);
}

// ===== カメラを使わずに開ける =================================================

function openAlt(reason) {
  const box = $("alt-reason");
  let key = "";
  if (reason === "aiFail" || reason === "aiBroken") key = "alt." + reason;
  else if (reason) key = inAppBrowser() ? "alt.inapp" : { denied: "alt.denied", none: "alt.none" }[reason] || "alt.failed";
  box.hidden = !key;
  if (key) setT(box, key);
  else delete box.dataset.t;
  $("alt-status").textContent = "";
  openDialog($("alt"));
}

// 撮った写真を、長い辺が max ピクセル以下になるよう縮めて canvas にする
async function fileToCanvas(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = el("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function openByPhoto(file) {
  const mine = current, status = $("alt-status"), key = keyByCode(current.letter.key);
  status.textContent = t("alt.checking");
  // どこで失敗したかで、伝えることが変わる（写真が読めない / AI を読み込めない / AI が動かない）
  let step = "alt.photoBad", faces;
  try {
    const canvas = await fileToCanvas(file, 1024);
    step = "alt.aiFail";
    await face.load(onAiProgress);
    step = "alt.aiBroken";
    faces = await face.readStill(canvas, key.id === "two" ? 3 : 1);
  } catch (e) {
    console.warn(e);
    if (current === mine && $("alt").open) status.textContent = t(step);
    return;
  }
  if (current !== mine || !$("alt").open) return;   // 調べているあいだに、別の画面へ移っていた
  const verdict = judgeStill(key.id, faces);
  if (!verdict.ok) {
    status.textContent = t({ noFace: "alt.photoNoFace", needTwo: "alt.photoTwo" }[verdict.hint] || "alt.photoMore");
    return;
  }
  const f = faces[0];
  // seconds を無限大にしておくと、笑顔のタイプ分けで「瞬間スマイル」（開くまでの速さで決まる）にならない
  finishUnlock("photo", { seconds: Infinity, peak: 1, smile: f.smile, smileL: f.smileL, smileR: f.smileR, open: f.open, squint: f.squint, winks: 0 });
}

let holdTimer = 0;

function holdStart() {
  if (holdTimer || !current) return;
  $("alt-hold").classList.add("holding");
  holdTimer = setTimeout(() => {
    holdEnd();
    finishUnlock("hold", null);
  }, HOLD_MS);
}

function holdEnd() {
  clearTimeout(holdTimer);
  holdTimer = 0;
  $("alt-hold").classList.remove("holding");
}

// ===== 手紙 ==================================================================

let resultCanvas = null;   // 共有用の開封レポート画像（Promise）。押してから作ると共有メニューが出せない端末があるので、先に作る

// 開封レポートに出す内容を、開け方と鍵から決める
function describeResult(key, result) {
  const out = { score: null, title: "", desc: "", time: "", share: t("share.resultPlain", { emoji: key.emoji }) };
  if (result.via === "hold") {
    out.title = t("rep.hold");
    return out;
  }
  if (key.id === "smile") {
    const type = smileType(result.stats);
    out.score = smileScore(result.stats);
    out.title = t(`type.${type}.name`);
    out.desc = t(`type.${type}.desc`);
  } else out.title = t(`key.${key.id}.done`);

  if (result.via === "photo") {
    out.time = t("rep.photo");
    return out;
  }
  const sec = Math.max(0.1, result.stats.seconds).toFixed(1);
  out.time = t("rep.time", { sec });
  const line = out.score === null ? out.title : `${out.title} ${out.score}${t("rep.pts")}`;
  out.share = t("share.result", { sec, emoji: key.emoji, line });
  return out;
}

function showLetter(animate) {
  show("letter");
  const paper = $("l-paper");
  paper.classList.remove("reveal");
  paintLetter();
  if (animate && !reducedMotion()) {
    playOpening();
    void paper.offsetWidth;
    paper.classList.add("reveal");
  }
}

function paintLetter() {
  const { letter, id, mode } = current, key = keyByCode(letter.key), result = opened.get(id);
  const paper = $("l-paper");
  setTheme(paper, letter.theme);
  fillPaper(paper, letter);
  $("l-date").textContent = formatDate(letter.date);

  const rep = describeResult(key, result);
  $("r-emoji").textContent = key.emoji;
  $("r-score-wrap").hidden = rep.score === null;
  $("r-score").textContent = rep.score === null ? "" : String(rep.score);
  $("r-type").textContent = rep.title;
  $("r-desc").hidden = !rep.desc;
  $("r-desc").textContent = rep.desc;
  $("r-time").hidden = !rep.time;
  $("r-time").textContent = rep.time;
  resultCanvas = resultCard({
    emoji: key.emoji, label: t("rep.score"), score: rep.score, unit: t("rep.pts"),
    title: rep.title, desc: rep.desc, time: rep.time, brand: t("brand"), foot: t("card.foot"),
  }).catch(() => null);

  // 下のボタンは、だれの手紙かで変える:
  //   受け取った手紙 … 返事を書く / わたしも誰かに書く
  //   お試しの手紙   … 手紙を書いてみる
  //   自分の手紙     … 送る画面にもどる
  const reply = $("l-reply"), mine = $("l-mine");
  reply.hidden = mode === "demo";
  setT(reply, mode === "own" ? "let.back" : "let.reply");
  mine.hidden = mode === "own";
  setT(mine, mode === "demo" ? "let.write" : "let.mine");
  mine.classList.toggle("ghost", mode !== "demo");
  $("l-about").hidden = mode !== "received";

  paintSnap(result);
}

async function paintSnap(result) {
  const box = $("l-snap"), mine = current;
  box.hidden = true;
  if (!result.photo) return;
  const card = await polaroid(result.photo, t("snap.caption", { date: formatDate(new Date()) }), t("brand")).catch(() => null);
  if (!card || current !== mine || view !== "letter") return;
  const canvas = $("snap-canvas");
  canvas.width = card.width;
  canvas.height = card.height;
  canvas.getContext("2d").drawImage(card, 0, 0);
  box.hidden = false;
}

// 封筒が開いて便せんがせり上がる演出。終わったら幕を引いて、下に用意してある手紙を見せる
function playOpening() {
  const overlay = $("l-opening"), env = makeEnvelope($("l-env"), keyByCode(current.letter.key).emoji);
  overlay.classList.remove("out");
  overlay.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => env.classList.add("open")));
  setTimeout(() => confetti($("confetti"), CONFETTI), 450);
  setTimeout(() => overlay.classList.add("out"), 1350);
  setTimeout(() => {
    overlay.hidden = true;
  }, 1850);
}

function reply() {
  const { letter, mode } = current;
  if (mode === "own") return go("sealed");
  // 宛名と差出人を入れ替えて、返事を書き始められるようにする
  draft = freshDraft({ to: letter.from, from: letter.to, key: draft.key });
  saveDraft();
  go("write");
}

function writeMine() {
  // 受け取った人の名前（宛名）が分かっていれば、差出人に入れておく
  if (current?.mode === "received" && !draft.from) {
    draft.from = current.letter.to;
    saveDraft();
  }
  go("write");
}

// ===== 開けなかった ==========================================================

function showError(code) {
  errorCode = code === "version" ? "version" : "broken";
  current = null;
  show("error");
  paintError();
}

function paintError() {
  $("x-title").textContent = t(`err.${errorCode}T`);
  $("x-desc").textContent = t(`err.${errorCode}D`);
}

const PAINT = {
  home: paintHome,
  write: paintWrite,
  sealed: paintSealed,
  envelope: paintEnvelope,
  unlock: paintUnlock,
  letter: paintLetter,
  error: paintError,
};

// ===== 操作をつなぐ ==========================================================

function bind() {
  $("brand").addEventListener("click", e => {
    e.preventDefault();
    go("");
  });
  $("lang").addEventListener("click", () => {
    setLang(getLang() === "ja" ? "en" : "ja");
    repaint();
  });
  for (const id of ["home-write", "home-write2", "x-write"]) $(id).addEventListener("click", () => go("write"));
  $("home-demo").addEventListener("click", () => go("demo"));
  $("x-home").addEventListener("click", () => go(""));
  $("home-uses").addEventListener("click", e => {
    const chip = e.target.closest("[data-tpl]");
    if (!chip) return;
    if (chip.dataset.tpl) applyTemplate(chip.dataset.tpl, false);
    go("write");
  });

  // --- 書く ---
  const form = $("w-form");
  form.addEventListener("input", () => {
    readForm();
    $("w-error").textContent = "";
    paintDraft();
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    seal();
  });
  // 名前の欄で Enter を押しても、封をしない（変換を確定する Enter は、そのまま通す）
  for (const [id, next] of [["w-to", "w-msg"], ["w-from", null]]) {
    $(id).addEventListener("keydown", e => {
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (next) $(next).focus();
      else e.target.blur();
    });
  }
  $("w-tpls").addEventListener("click", e => {
    const chip = e.target.closest("[data-tpl]");
    if (chip && applyTemplate(chip.dataset.tpl, true)) paintWrite();
  });

  // --- 封ができた ---
  $("s-link").addEventListener("focus", e => e.target.select());
  $("s-copy").addEventListener("click", async () => {
    if (await copyText(letterUrl(sealed))) toast(t("sealed.copied"));
    else $("s-link").select();   // コピーできない環境では、選んだ状態にして手でコピーしてもらう
  });
  $("s-share").addEventListener("click", async () => {
    const { letter, url, cond } = sealedInfo();
    if (!(await shareLink(shareText(letter, cond), url)) && (await copyText(url))) toast(t("sealed.copied"));
  });
  $("s-qr").addEventListener("click", openQr);
  $("qr-save").addEventListener("click", async () => {
    // カードはフォントの読み込みを待ってから描くので、開いた直後はまだできていないことがある。できあがりを待つ
    const canvas = await qrCanvas;
    if (canvas) afterImage(await saveImage(canvas, "egao-qr.png"), $("qr-status"));
  });
  $("qr-close").addEventListener("click", () => closeDialog($("qr")));
  $("s-try").addEventListener("click", () => go(sealed));
  $("s-again").addEventListener("click", () => {
    draft = freshDraft({ from: draft.from, key: draft.key, theme: draft.theme });
    saveDraft();
    go("write");
  });

  // --- 届いた・開ける ---
  $("e-open").addEventListener("click", startUnlock);
  $("e-alt").addEventListener("click", () => openAlt());
  $("u-cancel").addEventListener("click", backToEnvelope);
  $("u-trouble").addEventListener("click", () => {
    backToEnvelope();
    openAlt();
  });
  $("u-sound").checked = soundOn;
  $("u-sound").addEventListener("change", e => {
    soundOn = e.target.checked;
    if (soundOn) armSound();
    try {
      localStorage.setItem("egao-sound", soundOn ? "1" : "0");
    } catch {
      // 覚えておけなくても、今回は切り替わる
    }
  });

  // --- カメラを使わずに開ける ---
  $("alt-file").addEventListener("change", e => {
    const file = e.target.files?.[0];
    e.target.value = "";   // 同じ写真をもう一度選んでも change が起きるようにする
    if (file && current) openByPhoto(file);
  });
  const hold = $("alt-hold");
  hold.addEventListener("pointerdown", e => {
    if (e.button) return;
    hold.setPointerCapture?.(e.pointerId);   // 指が少しずれても、押しつづけている扱いにする
    holdStart();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) hold.addEventListener(type, holdEnd);
  hold.addEventListener("keydown", e => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      holdStart();
    }
  });
  hold.addEventListener("keyup", holdEnd);
  hold.addEventListener("contextmenu", e => e.preventDefault());
  $("alt-close").addEventListener("click", () => closeDialog($("alt")));
  $("alt").addEventListener("close", holdEnd);
  // シートの外側（暗いところ）を押したら閉じる。
  // 暗いところを押しても、シートの中の余白を押しても、e.target はシート自身になる。押した位置で見分ける
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", e => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      if (!inside) closeDialog(dialog);
    });
  }

  // --- 手紙 ---
  $("r-share").addEventListener("click", async () => {
    const canvas = await resultCanvas;
    if (!canvas || !current) return;
    const rep = describeResult(keyByCode(current.letter.key), opened.get(current.id));
    afterImage(await shareImage(canvas, "egao-result.png", rep.share + "\n" + appBase()));
  });
  $("snap-save").addEventListener("click", async () => afterImage(await saveImage($("snap-canvas"), "egao-opened.png")));
  $("snap-send").addEventListener("click", async () => {
    afterImage(await shareImage($("snap-canvas"), "egao-opened.png", t("share.snap", { emoji: keyByCode(current.letter.key).emoji })));
  });
  $("l-reply").addEventListener("click", reply);
  $("l-mine").addEventListener("click", writeMine);
  $("l-about").addEventListener("click", () => go(""));

  // --- 画面の外で起きること ---
  window.addEventListener("hashchange", route);
  // ほかのアプリへ切り替えたら、カメラを止めて封筒の画面に戻す（映しっぱなしにしない）
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && view === "unlock" && cameraOn) backToEnvelope();
  });
  // ページを離れるときも同じ。封筒の画面まで戻しておかないと、「戻る」でこのページが復元されたとき（bfcache）に、
  // カメラの止まった開封画面がそのまま出てしまう
  window.addEventListener("pagehide", () => {
    if (view === "unlock") backToEnvelope();
    else stopUnlock();
  });
}

// Web フォントは、画面を出したあとで読み込む（読み込みを待たせない）。通信量を節約する設定の人には読み込ませない
function loadFonts() {
  if (navigator.connection?.saveData) return;
  const link = el("link");
  link.rel = "stylesheet";
  link.referrerPolicy = "no-referrer";
  link.href = "https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&family=Zen+Maru+Gothic:wght@500;700;900&display=swap";
  document.head.append(link);
}

bind();
startHeroSeal();
repaint();
route();
loadFonts();
