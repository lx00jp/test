// 顔を読み取る AI（MediaPipe Face Landmarker）とカメラ
// 方針:
//   - 実行される JavaScript は、すべて自分のサイト（vendor/）から読む。
//   - 大きなバイナリ 2 つ（WASM とモデル）だけ CDN から取り、SHA-256 が一致したものしか使わない。
//     一度取ったら Cache Storage に置くので、2 回目からは通信なしで動く（取り出すたびに SHA-256 をたしかめる）。
//   - 映像はこのファイルの中で数値（表情の特徴量）に変えて返す。映像そのものは外へ渡さない。
// 版を 0.10.21 に固定している理由は vendor/README.md に書いてある（1.x は計測データを送信するため）。

import { extractFeatures } from "./keys.js";

const MP_VERSION = "0.10.21";
const VENDOR = new URL("../vendor/mediapipe/", import.meta.url);
const NPM = [
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm/`,
  `https://unpkg.com/@mediapipe/tasks-vision@${MP_VERSION}/wasm/`,
];

const FILES = {
  wasm: {
    name: "vision_wasm_internal.wasm",
    loader: "vision_wasm_internal.js",
    bytes: 9574032,
    sha256: "f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7",
    urls: NPM.map(base => base + "vision_wasm_internal.wasm"),
  },
  wasmNoSimd: {   // SIMD 命令に対応していない古い端末用
    name: "vision_wasm_nosimd_internal.wasm",
    loader: "vision_wasm_nosimd_internal.js",
    bytes: 9448638,
    sha256: "3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4",
    urls: NPM.map(base => base + "vision_wasm_nosimd_internal.wasm"),
  },
  model: {
    name: "face_landmarker.task",
    bytes: 3758596,
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    urls: [
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      new URL("face_landmarker.task", VENDOR).href,   // 予備。配布元が消えても動くように、同じものを自分のサイトにも置いている
    ],
  },
};

// --- ファイルの取得（キャッシュ → CDN の順） -----------------------------------

const CACHE_NAME = "egao-ai-" + MP_VERSION;
const STALL_MS = 20000;   // この時間 1 バイトも届かなければ、次の取得先に切り替える

// Cache Storage のキー。どの CDN から取っても同じ場所に入るように、取得先とは別の名前をつける
const cacheKey = file => new URL("cache/" + file.name, VENDOR).href;

async function readCache(file) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(cacheKey(file));
    if (!hit) return null;
    const buf = await hit.arrayBuffer();
    // 保存してあったものも、使う前に毎回たしかめる。Cache Storage は同じサイトのほかのページからも書き換えられるため
    if (await matches(buf, file)) return buf;
    await cache.delete(cacheKey(file));
    return null;
  } catch {
    return null;   // Cache Storage が使えない環境では、毎回ダウンロードする
  }
}

async function writeCache(file, buf) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(cacheKey(file), new Response(buf, { headers: { "content-type": "application/octet-stream" } }));
    // 古い版のキャッシュは消す
    for (const name of await caches.keys()) if (name.startsWith("egao-ai-") && name !== CACHE_NAME) caches.delete(name);
  } catch {
    // 容量不足などで保存できなくても、今回はそのまま使える
  }
}

async function sha256(buf) {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

// 中身が、このファイルに書いてある SHA-256 と一致するか。1 バイトでも違えば使わない
// （CDN での差し替え、通信中の破損、保存してあったものの書き換えへの備え）。
// crypto.subtle は https か localhost でしか使えない。カメラも同じ条件なので、本番では必ず検証される。
async function matches(buf, file) {
  if (buf.byteLength !== file.bytes) return false;
  return !crypto.subtle || (await sha256(buf)) === file.sha256;
}

async function download(url, onBytes) {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), STALL_MS);
  try {
    const res = await fetch(url, { credentials: "omit", signal: abort.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    if (!res.body) return await res.arrayBuffer();
    // 進み具合を表示するため、届いた分から順に読む
    const reader = res.body.getReader(), chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onBytes(received);
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), STALL_MS);
    }
    const out = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.length; }
    return out.buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function getFile(file, onBytes) {
  const cached = await readCache(file);
  if (cached) {
    onBytes(file.bytes);
    return cached;
  }
  let lastError;
  for (const url of file.urls) {
    try {
      const buf = await download(url, onBytes);
      if (!(await matches(buf, file))) throw new Error("hash mismatch: " + url);
      onBytes(file.bytes);
      writeCache(file, buf);
      return buf;
    } catch (e) {
      lastError = e;
      onBytes(0);
    }
  }
  throw lastError;
}

// --- AI の準備 ---------------------------------------------------------------

let landmarker = null;
let loading = null;
let mode = { runningMode: "VIDEO", numFaces: 1 };
const listeners = new Set();
let lastProgress = 0;

function report(p) {
  lastProgress = p;
  for (const fn of listeners) fn(p);
}

// AI を読み込む。何度呼んでも読み込みは 1 回だけ。onProgress には 0〜1 が渡る
export function load(onProgress) {
  if (onProgress) {
    listeners.add(onProgress);
    onProgress(lastProgress);
  }
  if (!loading) {
    loading = doLoad().catch(e => {
      loading = null;   // 失敗したら、次に呼ばれたときにやり直せるようにする
      report(0);
      throw e;
    });
  }
  return loading;
}

export function isReady() {
  return landmarker !== null;
}

async function doLoad() {
  const vision = await import(new URL("vision_bundle.mjs", VENDOR).href);
  const simd = await vision.FilesetResolver.isSimdSupported();
  const wasmFile = simd ? FILES.wasm : FILES.wasmNoSimd;

  const got = { wasm: 0, model: 0 };
  const total = wasmFile.bytes + FILES.model.bytes;
  const tell = () => report(0.92 * Math.min(1, (got.wasm + got.model) / total));
  const [wasm, model] = await Promise.all([
    getFile(wasmFile, n => { got.wasm = n; tell(); }),
    getFile(FILES.model, n => { got.model = n; tell(); }),
  ]);

  // 検証ずみの WASM を、ブラウザの中だけで通じる一時的な URL（blob:）にして MediaPipe に渡す
  const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: "application/wasm" }));
  try {
    landmarker = await vision.FaceLandmarker.createFromOptions(
      { wasmLoaderPath: new URL(wasmFile.loader, VENDOR).href, wasmBinaryPath: wasmUrl },
      {
        // CPU で動かす。GPU のほうが速い端末もあるが、機種ごとの不具合が多く「誰でも開けられる」を優先した
        baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: "CPU" },
        // 映像を渡すための作業用の canvas。渡さないと MediaPipe はブラウザの名前を見て OffscreenCanvas を選ぶが、
        // iOS 16 のアプリ内ブラウザのように「OffscreenCanvas はあるが WebGL は使えない」環境を見分けられない
        canvas: document.createElement("canvas"),
        runningMode: mode.runningMode,
        numFaces: mode.numFaces,
        outputFaceBlendshapes: true,
      });
  } finally {
    URL.revokeObjectURL(wasmUrl);
  }
  report(1);
}

// 動かなくなった AI を捨てる。次の load() で、保存ずみのファイルから作り直される
function discard() {
  try {
    landmarker?.close();
  } catch {
    // 壊れているものは、閉じるのにも失敗することがある
  }
  landmarker = null;
  loading = null;
  report(0);
}

async function setMode(runningMode, numFaces) {
  if (mode.runningMode === runningMode && mode.numFaces === numFaces) return;
  mode = { runningMode, numFaces };
  await landmarker.setOptions(mode);
}

// MediaPipe の結果 → 顔ごとの特徴量（大きい顔から順）
function toFaces(result, width, height) {
  const faces = [];
  const all = result.faceLandmarks || [];
  for (let i = 0; i < all.length; i++) {
    const pts = all[i], blend = {};
    for (const c of result.faceBlendshapes?.[i]?.categories || []) blend[c.categoryName] = c.score;
    faces.push(extractFeatures(blend, k => [pts[k].x * width, pts[k].y * height], width));
  }
  return faces.sort((a, b) => b.size - a.size);
}

// --- カメラ -----------------------------------------------------------------

export class CameraError extends Error {
  // code: "unsupported" この環境では使えない / "denied" 許可されなかった / "none" カメラがない /
  //       "cancelled" 開いている途中で閉じられた / "failed" そのほか
  constructor(code) {
    super("camera: " + code);
    this.code = code;
  }
}

let stream = null;
let cameraRun = 0;   // openCamera / closeCamera のたびに進む番号。許可を待つあいだに閉じられたことに気づくために使う

export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported");
  closeCamera(video);
  const run = cameraRun;
  let got;
  try {
    got = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    });
  } catch (e) {
    if (e.name === "NotAllowedError" || e.name === "SecurityError") throw new CameraError("denied");
    if (e.name === "NotFoundError" || e.name === "OverconstrainedError") throw new CameraError("none");
    throw new CameraError("failed");
  }
  if (run !== cameraRun) {
    // 許可を待っているあいだに closeCamera() が呼ばれた。いま開いたカメラは使わずに、すぐ止める
    // （止めないと、だれも見ていないのにカメラがついたままになる）
    for (const track of got.getTracks()) track.stop();
    throw new CameraError("cancelled");
  }
  stream = got;
  video.srcObject = stream;
  try {
    await video.play();
  } catch {
    const cancelled = run !== cameraRun;
    if (!cancelled) closeCamera(video);
    throw new CameraError(cancelled ? "cancelled" : "failed");
  }
}

export function closeCamera(video) {
  cameraRun++;
  if (stream) for (const track of stream.getTracks()) track.stop();
  stream = null;
  if (video) video.srcObject = null;
}

const MAX_FAILS = 10;   // 続けてこの回数だけ読み取りに失敗したら、AI が壊れたとみなす

// カメラの映像を読みつづける。onFaces(顔の特徴量の配列, 前回からの秒数) が呼ばれる。戻り値は止めるための関数。
// AI が途中で動かなくなったら、読み取りをやめて onBroken() を呼ぶ
export async function watch(video, numFaces, onFaces, onBroken) {
  await setMode("VIDEO", numFaces);
  let alive = true, last = 0, wait = 45, seenTime = -1, fails = 0;
  const tick = () => {
    if (!alive) return;
    requestAnimationFrame(tick);
    const now = performance.now();
    // 新しいコマが来ていないとき、前回から間がないときは何もしない
    if (video.readyState < 2 || video.currentTime === seenTime || now - last < wait) return;
    seenTime = video.currentTime;
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    let faces = [];
    try {
      faces = toFaces(landmarker.detectForVideo(video, now), video.videoWidth, video.videoHeight);
      fails = 0;
    } catch (e) {
      console.warn(e);
      // 1 コマだけの失敗は「顔なし」として読み飛ばす。続くなら待っても直らないので、作り直せるように捨てて知らせる
      if (++fails >= MAX_FAILS) {
        alive = false;
        discard();
        onBroken?.();
        return;
      }
    }
    // 推論は画面の描画と同じスレッドで動く。遅い端末でも演出が固まらないよう、推論時間の 1.7 倍は間をあける
    wait = Math.max(45, (performance.now() - now) * 1.7);
    onFaces(faces, dt);
  };
  requestAnimationFrame(tick);
  return () => { alive = false; };
}

// 写真 1 枚を読む（カメラが使えない環境のための道）
export async function readStill(image, numFaces) {
  await setMode("IMAGE", numFaces);
  const width = image.naturalWidth || image.videoWidth || image.width;
  const height = image.naturalHeight || image.videoHeight || image.height;
  try {
    return toFaces(landmarker.detect(image), width, height);
  } catch (e) {
    discard();   // 次に試すときは、新しい AI で読む
    throw e;
  }
}
