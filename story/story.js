// 1バイトの旅: スクロール量に合わせて、3D のカメラと「バイト」の位置を動かす。
//
// 考え方
//   - ページ全体のスクロール量を「章番号 p」（0.0〜6.0 の小数）に直す。
//     p = 2.5 なら「2 章と 3 章のちょうど中間」。
//   - カメラの位置、バイトの位置、LED の点灯などは、すべて p だけから決める。
//     時間ではなく p で決めるので、上へ戻れば巻き戻る。
//   - 3D モデルは画像や 3D ファイルを使わず、箱・円柱・球の組み合わせで作る。

import * as THREE from "three";

const canvas = document.getElementById("scene");

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (err) {
  document.getElementById("fallback").style.display = "flex";
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a12);
scene.fog = new THREE.Fog(0x070a12, 18, 40);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

// --- 光 -------------------------------------------------------------------

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a1208, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-4, 10, 6);
scene.add(sun);

// --- 部品を作る小さな関数 ------------------------------------------------

function box(w, h, d, color, options = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...options });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

// 文字を書いた板（看板）。canvas に文字を描いて、それを画像として貼る
function label(text, color = "#ffcf5a", size = 1) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext("2d");
  ctx.font = "bold 56px Consolas, monospace";
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 48);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  sprite.scale.set(1.6 * size, 0.6 * size, 1);
  return sprite;
}

// --- 基板 -----------------------------------------------------------------

const board = box(13, 0.2, 8, 0x0f5132, { roughness: 0.8 });
board.position.y = -0.1;
scene.add(board);

// 基板の配線（金色の細い線）
const GOLD = 0xc9a227;
function trace(x1, z1, x2, z2) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const t = box(length, 0.02, 0.12, GOLD, { metalness: 0.8, roughness: 0.3 });
  t.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2);
  t.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  scene.add(t);
}

// UART コネクタ（データの入り口）
const connector = box(1.2, 0.8, 1.6, 0x2b2f3a);
connector.position.set(-5.8, 0.4, 0);
scene.add(connector);
for (let i = 0; i < 4; i++) {
  const pin = box(0.5, 0.12, 0.12, 0xd8d8d8, { metalness: 0.9, roughness: 0.2 });
  pin.position.set(-6.6, 0.4, -0.45 + i * 0.3);
  scene.add(pin);
}
const uartLabel = label("UART", "#9aa3b5", 0.8);
uartLabel.position.set(-5.8, 1.3, 0);
scene.add(uartLabel);

// マイコン本体と、まわりのピン
const chip = box(2.6, 0.4, 2.6, 0x15171c, { roughness: 0.4 });
chip.position.set(0, 0.2, 0);
scene.add(chip);
const PIN_COUNT = 8;
for (let side = 0; side < 4; side++) {
  for (let i = 0; i < PIN_COUNT; i++) {
    const offset = -1.05 + (i * 2.1) / (PIN_COUNT - 1);
    const pin = box(0.08, 0.06, 0.35, 0xd8d8d8, { metalness: 0.9, roughness: 0.2 });
    // 4 辺に同じ並びを回転して配置する
    const angle = (side * Math.PI) / 2;
    const x = offset, z = 1.45;
    pin.position.set(x * Math.cos(angle) + z * Math.sin(angle), 0.06, -x * Math.sin(angle) + z * Math.cos(angle));
    pin.rotation.y = angle;
    scene.add(pin);
  }
}
const chipLabel = label("MCU", "#6b7385", 0.7);
chipLabel.position.set(0, 0.75, 0);
scene.add(chipLabel);

// LED 8 個（左が bit7、右が bit0）
const LED_Z = 2.8;
const LED_X0 = 2.4;
const LED_STEP = 0.45;
const leds = [];
for (let i = 0; i < 8; i++) {
  const bit = 7 - i;
  const x = LED_X0 + i * LED_STEP;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 20),
    new THREE.MeshStandardMaterial({ color: 0x3a1010, emissive: 0xff3b30, emissiveIntensity: 0, transparent: true, opacity: 0.85 }));
  base.position.set(x, 0.15, LED_Z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), base.material);
  dome.position.set(x, 0.3, LED_Z);
  scene.add(base, dome);

  const glow = new THREE.PointLight(0xff3b30, 0, 1.6);
  glow.position.set(x, 0.6, LED_Z);
  scene.add(glow);

  const bitLabel = label(`b${bit}`, "#6b7385", 0.4);
  bitLabel.position.set(x, -0.0, LED_Z + 0.55);
  scene.add(bitLabel);

  trace(1.3, 0.9 - i * 0.05, x, LED_Z - 0.2);
  leds.push({ bit, material: base.material, glow });
}

// 配線: コネクタ → マイコン
trace(-5.2, 0, -1.3, 0);

// --- リングバッファ（マイコンの上に浮かぶ 8 マスの輪） ------------------

const RING_CENTER = new THREE.Vector3(0, 2.4, 0);
const RING_RADIUS = 1.5;
const RING_START = Math.PI / 2;   // マス 0 をカメラ側（手前）に置く
const ring = new THREE.Group();
ring.position.copy(RING_CENTER);
scene.add(ring);

const cells = [];
for (let i = 0; i < 8; i++) {
  const angle = RING_START + (i / 8) * Math.PI * 2;
  const cell = box(0.55, 0.4, 0.55, 0x1c2433, { transparent: true, opacity: 0.9 });
  cell.position.set(Math.cos(angle) * RING_RADIUS, 0, Math.sin(angle) * RING_RADIUS);
  cell.rotation.y = -angle;
  ring.add(cell);

  const index = label(String(i), "#6b7385", 0.35);
  index.position.set(Math.cos(angle) * (RING_RADIUS + 0.55), -0.1, Math.sin(angle) * (RING_RADIUS + 0.55));
  ring.add(index);
  cells.push(cell);
}

// head（次に書く場所）と tail（次に読む場所）の目印
function marker(color) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 16),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 }));
  cone.rotation.x = Math.PI;   // 下向き
  ring.add(cone);
  return cone;
}
const headMarker = marker(0x34c759);
const tailMarker = marker(0xff453a);

function placeMarker(cone, slot, height) {
  const angle = RING_START + (slot / 8) * Math.PI * 2;
  cone.position.set(Math.cos(angle) * RING_RADIUS, height, Math.sin(angle) * RING_RADIUS);
}

// 輪をうっすら見せる床
const ringFloor = new THREE.Mesh(new THREE.RingGeometry(RING_RADIUS - 0.45, RING_RADIUS + 0.45, 48),
  new THREE.MeshBasicMaterial({ color: 0x2b59c3, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
ringFloor.rotation.x = -Math.PI / 2;
ringFloor.position.y = -0.22;
ring.add(ringFloor);

// --- 主人公の 1 バイト ----------------------------------------------------

const packet = new THREE.Group();
const packetCube = box(0.45, 0.45, 0.45, 0xffcf5a, { emissive: 0xffaa00, emissiveIntensity: 0.9 });
const packetLight = new THREE.PointLight(0xffcf5a, 4, 4);
const packetLabel = label("0x41", "#ffcf5a", 0.9);
packetLabel.position.y = 0.7;
packet.add(packetCube, packetLight, packetLabel);
scene.add(packet);

// --- 章ごとの設定 ---------------------------------------------------------
// 章 p ちょうどのときの [カメラ位置, 見る場所, 主役の場所, バイトの位置]
// PC では文章のカードを左右に置くので、主役が反対側に来るよう「見る場所」をずらしている。
// スマホではカードが下に来るので、主役（focus）を画面の上半分の真ん中に置く。
// バイトの位置が null の章では、バイトは消えている（LED に変わった）

const RING_SLOT0 = new THREE.Vector3(Math.cos(RING_START) * RING_RADIUS, 0, Math.sin(RING_START) * RING_RADIUS).add(RING_CENTER);
const KEYFRAMES = [
  { cam: [0, 11, 13],    look: [0, 0, 0],      focus: [0, 0, 0], byte: [-9, 0.5, 0] },      // 0 全体
  { cam: [-9, 3.5, 5],   look: [-5, 0.3, 0],   focus: [-5.8, 0.6, 0], byte: [-5.8, 1.1, 0] },    // 1 UART に届く
  { cam: [-3.5, 3, 5],   look: [-1, 0.5, 0],   focus: [-1.5, 0.5, 0], byte: [-1.6, 0.5, 0] },    // 2 マイコンの入り口
  { cam: [-1.4, 5.5, 7],  look: [-1.4, 2.0, 0],    focus: [0, 2.2, 0], byte: RING_SLOT0.toArray() }, // 3 リングバッファ
  { cam: [3.6, 4.5, 7.5], look: [3.6, 0.8, 1.5],  focus: [2.6, 0.6, 2], byte: [1.8, 0.6, 1.6] },   // 4 CPU が取り出す
  { cam: [5.3, 4.2, 9.5], look: [5.3, 0.3, 2.8], focus: [4, 0.3, 2.8], byte: null },             // 5 LED
  { cam: [-4.5, 8, 12],  look: [-2.5, 0.5, 0.5], focus: [0, 0.5, 0.5], byte: null },             // 6 エピローグ
];
const LAST = KEYFRAMES.length - 1;

// 0〜1 を、はじめと終わりがなめらかな 0〜1 に変える
const smooth = t => t * t * (3 - 2 * t);
const lerp3 = (a, b, t) => new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), t);

function bytePosition(p) {
  const i = Math.min(Math.floor(p), LAST - 1);
  const a = KEYFRAMES[i].byte;
  const b = KEYFRAMES[i + 1].byte ?? [LED_X0 + 3.5 * LED_STEP, 0.6, LED_Z];   // 4→5 で LED の方へ向かいながら消える
  if (!a) return null;
  return lerp3(a, b, smooth(p - i));
}

// --- スクロール → p ------------------------------------------------------

const progressBar = document.getElementById("progress");
let targetP = 0;
let shownP = 0;
let isPortrait = false;

function readScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? window.scrollY / max : 0;
  targetP = ratio * LAST;
  progressBar.style.width = `${ratio * 100}%`;
}
window.addEventListener("scroll", readScroll, { passive: true });

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 縦長の画面（スマホ）では、横がはみ出さないように少し引いて撮る
  isPortrait = w < h;
  camera.zoom = isPortrait ? 0.65 : 1;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

// --- 毎フレームの描画 -----------------------------------------------------

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = new THREE.Clock();

function update() {
  const time = clock.getElapsedTime();
  // 表示中の p を、目標の p へ少しずつ近づける（スクロールが速くても動きがなめらか）
  shownP += (targetP - shownP) * (reduceMotion ? 1 : 0.08);
  const p = shownP;

  // カメラ
  const i = Math.min(Math.floor(p), LAST - 1);
  const t = smooth(p - i);
  const cam = lerp3(KEYFRAMES[i].cam, KEYFRAMES[i + 1].cam, t);
  const look = lerp3(KEYFRAMES[i].look, KEYFRAMES[i + 1].look, t);
  if (isPortrait) {
    // カメラと見る場所の位置関係はそのままに、主役のほうへ平行移動する
    const focus = lerp3(KEYFRAMES[i].focus, KEYFRAMES[i + 1].focus, t);
    const shift = focus.clone().sub(look);
    cam.add(shift);
    look.add(shift);
    look.y -= 1.2;   // 見る場所を下げると、主役は画面の上側に写る
  }
  camera.position.copy(cam);
  camera.lookAt(look);

  // バイト（4.6 章を過ぎたら小さくなって消える = LED に変わる）
  const pos = bytePosition(p);
  const fade = THREE.MathUtils.clamp((4.8 - p) / 0.2, 0, 1);
  packet.visible = pos !== null && fade > 0;
  if (packet.visible) {
    packet.position.copy(pos);
    packet.position.y += reduceMotion ? 0 : Math.sin(time * 3) * 0.06;
    packetCube.rotation.y = reduceMotion ? 0 : time * 1.2;
    packet.scale.setScalar(fade);
  }

  // リングバッファ: 3 章でマス 0 に入り（head が進む）、4 章で取り出す（tail が進む）
  const stored = p > 2.85 && p < 3.75;
  cells.forEach((cell, n) => {
    const filled = n === 0 && stored;
    cell.material.color.set(filled ? 0xffcf5a : 0x1c2433);
    cell.material.emissive.set(filled ? 0x553300 : 0x000000);
  });
  placeMarker(headMarker, p > 2.85 ? 1 : 0, 0.55 + (reduceMotion ? 0 : Math.sin(time * 4) * 0.05));
  placeMarker(tailMarker, p > 3.75 ? 1 : 0, 0.95);
  ring.rotation.y = reduceMotion ? 0 : Math.sin(time * 0.3) * 0.15;
  ringFloor.material.opacity = p > 2.3 && p < 4.3 ? 0.25 : 0.08;

  // LED: 0x41 の 1 になっているビットだけ光る
  const ledOn = THREE.MathUtils.clamp((p - 4.6) / 0.3, 0, 1);
  for (const led of leds) {
    const on = (0x41 >> led.bit) & 1;
    led.material.emissiveIntensity = on ? 2.2 * ledOn : 0;
    led.glow.intensity = on ? 3 * ledOn : 0;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(update);
}

resize();
readScroll();
shownP = targetP;
update();
