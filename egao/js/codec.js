// 手紙 ⇄ リンク の変換
// 方針: サーバーにもデータベースにも保存しない。手紙はリンクの「#」より後ろにだけ存在する。
//       「#」以降（フラグメント）はブラウザがサーバーへ送らない部分なので、
//       手紙の中身が通るのは、送り主の端末 → メッセージアプリ → 受け取り主の端末 だけになる。
// 注意: これは暗号ではない。笑顔を「鍵」にする遊びであって、秘密を守る仕組みではない。

export const LIMITS = { to: 20, from: 20, msg: 300 };

const VERSION = 1;
const PREFIX = "L";   // 手紙のリンクだと見分けるための先頭の 1 文字
const SUFFIX = "z";   // 末尾は必ず英字にする（理由は encodeLetter のコメント）
const EPOCH = Date.UTC(2024, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

// --- 文字列の整形 -----------------------------------------------------------

// 制御文字を取り除き、文字数（見た目の 1 文字 = コードポイント）で切る
function clean(text, max, keepNewline) {
  let s = String(text ?? "").replace(/\r\n?/g, "\n");
  s = keepNewline ? s.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "") : s.replace(/[\u0000-\u001f\u007f]/g, " ");
  // 相手のいないサロゲート（絵文字の半分だけ）も取り除く。手で打った文章には現れないが、リンクを作り変えれば入れられる。
  // 残っていると、共有用のリンクを組み立てるとき（encodeURIComponent）にエラーになる
  s = s.replace(/\p{Cs}/gu, "");
  s = s.trim();
  const chars = Array.from(s);   // 絵文字を途中で割らないように、コードポイント単位で数える
  return chars.length > max ? chars.slice(0, max).join("") : s;
}

export function normalizeLetter(letter) {
  return {
    key: letter.key | 0,
    theme: letter.theme | 0,
    to: clean(letter.to, LIMITS.to, false),
    from: clean(letter.from, LIMITS.from, false),
    msg: clean(letter.msg, LIMITS.msg, true),
    date: letter.date instanceof Date ? letter.date : new Date(),
  };
}

// --- バイト列の道具 ---------------------------------------------------------

function utf16Bytes(s) {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = c >> 8;
  }
  return out;
}

function utf16String(bytes) {
  let s = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
  return s;
}

// CRC-16/CCITT。リンクが途中で切れたり 1 文字欠けたりしたのを見つけるための検算
function crc16(bytes, end) {
  let crc = 0xffff;
  for (let i = 0; i < end; i++) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// かんたんな目隠し。Base64 を戻しただけでは本文が読めないようにする（暗号ではない）。
// 同じ処理を 2 回かけると元に戻るので、書くときも読むときもこの関数を使う。
function mask(bytes) {
  let x = 0x9e3779b9 ^ bytes.length;
  for (let i = 1; i < bytes.length; i++) {   // 0 バイト目（バージョン）はそのまま残す
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    bytes[i] ^= x & 0xff;
  }
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// --- 変換 -------------------------------------------------------------------

// 手紙 → リンクの # 以降に置く文字列
// 並び: [版][鍵][便せん][フラグ][日付 2 バイト][本文...][検算 2 バイト]
export function encodeLetter(letter) {
  const l = normalizeLetter(letter);
  if (!l.msg) throw new LetterError("empty");

  // 宛名・差出人・本文を 1 本につなぐ。区切りは本文に現れない NUL 文字
  const text = [l.to, l.from, l.msg].join("\u0000");

  // 日本語は UTF-8 だと 1 文字 3 バイト、UTF-16 なら 2 バイト。英数字は逆。短くなるほうを選ぶ
  const utf8 = new TextEncoder().encode(text);
  const utf16 = utf16Bytes(text);
  const useUtf16 = utf16.length < utf8.length;
  const body = useUtf16 ? utf16 : utf8;

  // 「封をした日」は送り主の端末の日付（時刻は入れない）
  const d = l.date;
  const day = Math.max(0, Math.min(0xffff, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / DAY_MS)));

  const bytes = new Uint8Array(6 + body.length + 2);
  bytes[0] = VERSION;
  bytes[1] = l.key & 0xff;
  bytes[2] = l.theme & 0xff;
  bytes[3] = useUtf16 ? 1 : 0;
  bytes[4] = day >> 8;
  bytes[5] = day & 0xff;
  bytes.set(body, 6);
  const crc = crc16(bytes, bytes.length - 2);
  bytes[bytes.length - 2] = crc >> 8;
  bytes[bytes.length - 1] = crc & 0xff;
  mask(bytes);

  // Base64URL は「-」や「_」で終わることがあり、メッセージアプリがそこをリンクの外と見なして
  // 切り落とすことがある。末尾に必ず英字を置いておけば、切られたかどうかも分かる。
  return PREFIX + toBase64Url(bytes) + SUFFIX;
}

export class LetterError extends Error {
  // code: "empty" 本文なし / "format" 手紙のリンクではない / "version" 新しい形式 / "broken" 途中で切れている
  constructor(code) {
    super("letter: " + code);
    this.code = code;
  }
}

export function looksLikeLetter(hash) {
  return typeof hash === "string" && hash.length >= 14 && hash.startsWith(PREFIX) && /^[A-Za-z0-9_-]+$/.test(hash);
}

// リンクの # 以降 → 手紙
export function decodeLetter(hash) {
  if (!looksLikeLetter(hash)) throw new LetterError("format");
  if (!hash.endsWith(SUFFIX)) throw new LetterError("broken");

  let bytes;
  try {
    bytes = fromBase64Url(hash.slice(PREFIX.length, -SUFFIX.length));
  } catch {
    throw new LetterError("broken");
  }
  if (bytes.length < 9) throw new LetterError("broken");
  if (bytes[0] !== VERSION) throw new LetterError(bytes[0] > VERSION ? "version" : "format");

  mask(bytes);
  const crc = crc16(bytes, bytes.length - 2);
  if (bytes[bytes.length - 2] !== crc >> 8 || bytes[bytes.length - 1] !== (crc & 0xff)) throw new LetterError("broken");

  const body = bytes.subarray(6, bytes.length - 2);
  const text = bytes[3] & 1 ? utf16String(body) : new TextDecoder().decode(body);
  const parts = text.split("\u0000");
  if (parts.length !== 3) throw new LetterError("broken");

  const day = (bytes[4] << 8) | bytes[5];
  const utc = new Date(EPOCH + day * DAY_MS);
  // 受け取った側でも、同じ整形をもう一度かける（リンクを手で書き換えられても長さや制御文字を守る）
  const l = normalizeLetter({
    key: bytes[1],
    theme: bytes[2],
    to: parts[0],
    from: parts[1],
    msg: parts[2],
    date: new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()),
  });
  if (!l.msg) throw new LetterError("broken");
  return l;
}
