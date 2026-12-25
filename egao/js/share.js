// リンクの組み立てと、共有・コピー・保存

import { getLang } from "./i18n.js";

// このアプリが置かれている場所（例: https://example.com/egao/）。どのフォルダに置いても動くように、今の URL から求める
export function appBase() {
  return new URL(".", location.origin + location.pathname).href;
}

// 相手に送るリンク。
//   l/                      … 「手紙が届いています」というプレビュー（OGP）を出すための入口ページ。開くとすぐ本体へ移る
//   ?openExternalBrowser=1  … LINE に「アプリの中ではなく Safari / Chrome で開いて」と伝える印。
//                             LINE の中のブラウザはカメラが使えないことがあるため
//   #…                      … 手紙そのもの。# 以降はサーバーへ送られない
export function letterUrl(hash) {
  // プレビューの文面は入口ページごとに決まっているので、書いた人の言語に合わせて入口を選ぶ
  const entry = getLang() === "en" ? "l/en/" : "l/";
  return new URL(entry, appBase()).href + "?openExternalBrowser=1#" + hash;
}

// アプリの中のブラウザ（カメラが使えないことがある）かどうか
export function inAppBrowser() {
  const ua = navigator.userAgent || "";
  if (/\bLine\//i.test(ua)) return "LINE";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/Twitter/i.test(ua)) return "X";
  if (/TikTok|musical_ly|Bytedance/i.test(ua)) return "TikTok";
  return null;
}

export const lineShareUrl = (text, url) => "https://line.me/R/share?text=" + encodeURIComponent(text + "\n" + url);
export const xShareUrl = (text, url) => "https://x.com/intent/post?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(url);

export const canShare = () => typeof navigator.share === "function";

// 端末の共有メニューを出す。出せなかったら false
export async function shareLink(text, url) {
  if (!canShare()) return false;
  try {
    await navigator.share({ text, url });
  } catch (e) {
    if (e.name !== "AbortError") return false;   // 共有メニューを閉じただけなら、失敗ではない
  }
  return true;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 古いブラウザや、許可のない環境のための昔ながらの方法
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

const toBlob = canvas => new Promise(resolve => canvas.toBlob(resolve, "image/png"));

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// 画像を共有メニューに渡してみる。戻り値: "shared" 渡せた / "closed" メニューが閉じられた・すでに出ている / null 渡せない
async function tryShare(data) {
  if (!canShare() || !navigator.canShare?.(data)) return null;
  try {
    await navigator.share(data);
    return "shared";
  } catch (e) {
    // AbortError は、共有メニューを閉じただけ。InvalidStateError は、ボタンを続けて押して、すでにメニューが出ているとき
    return e.name === "AbortError" || e.name === "InvalidStateError" ? "closed" : null;
  }
}

// 画像を共有メニューに渡す。対応していない環境ではダウンロードにする。
// 戻り値: "shared" / "closed" / "downloaded" ダウンロードにした / "failed" 画像を作れなかった
export async function shareImage(canvas, filename, text) {
  const blob = await toBlob(canvas);
  if (!blob) return "failed";
  const shared = await tryShare({ files: [new File([blob], filename, { type: "image/png" })], text });
  if (shared) return shared;
  download(blob, filename);
  return "downloaded";
}

// 画像を保存する。iPhone ではダウンロードしても「写真」に入らないので、共有メニュー（「画像を保存」がある）を使う。
// 戻り値は shareImage と同じ
export async function saveImage(canvas, filename) {
  const blob = await toBlob(canvas);
  if (!blob) return "failed";
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const shared = isApple ? await tryShare({ files: [new File([blob], filename, { type: "image/png" })] }) : null;
  if (shared) return shared;
  download(blob, filename);
  return "downloaded";
}
