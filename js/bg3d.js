// 全ページ共通の 3D 背景。「1バイトの旅」と同じ部品（マイコン・LED・リングバッファ）を
// 画面の奥にゆっくり回して見せる。
//
// 使い方: <canvas id="bg3d"></canvas> を置き、このファイルを type="module" で読み込む。
//         canvas に data-dim="1" を付けると暗めに表示する（アプリ画面など、操作の邪魔をしないように）。
//
// 動き
//   - LED 8 個は 2 進数のカウンター。0.5 秒ごとに 1 ずつ増える値を、そのままビットで光らせる。
//   - 光る箱（1 バイト）がリングバッファの 8 マスを順番に回る。
//   - スクロールするとカメラが回り込む。

import * as THREE from "three";

const canvas = document.getElementById("bg3d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch {
  canvas.remove();   // WebGL が使えない環境では背景なしで表示する
  throw new Error("WebGL is not available");
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
if (canvas.dataset.dim) canvas.style.opacity = "0.35";

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x070a12, 12, 30);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a1208, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(-4, 10, 6);
scene.add(sun);

function box(w, h, d, color, options = {}) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...options }));
}

// 全体を 1 つのグループにまとめ、グループごと回す
const world = new THREE.Group();
scene.add(world);

// 基板
const board = box(10, 0.2, 7, 0x0f5132, { roughness: 0.8 });
board.position.y = -0.1;
world.add(board);

// マイコンとピン
const chip = box(2.4, 0.4, 2.4, 0x15171c, { roughness: 0.4 });
chip.position.y = 0.2;
world.add(chip);
for (let side = 0; side < 4; side++) {
  for (let i = 0; i < 8; i++) {
    const pin = box(0.08, 0.06, 0.3, 0xd8d8d8, { metalness: 0.9, roughness: 0.2 });
    const angle = (side * Math.PI) / 2;
    const x = -0.95 + (i * 1.9) / 7;
    const z = 1.35;
    pin.position.set(x * Math.cos(angle) + z * Math.sin(angle), 0.05, -x * Math.sin(angle) + z * Math.cos(angle));
    pin.rotation.y = angle;
    world.add(pin);
  }
}

// LED 8 個（左が bit7）
const leds = [];
for (let i = 0; i < 8; i++) {
  const material = new THREE.MeshStandardMaterial({ color: 0x3a1010, emissive: 0xff3b30, emissiveIntensity: 0 });
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 16), material);
  led.position.set(-1.6 + i * 0.46, 0.18, 2.6);
  world.add(led);

  const trace = box(0.04, 0.02, 1.0, 0xc9a227, { metalness: 0.8, roughness: 0.3 });
  trace.position.set(led.position.x * 0.6, 0.01, 1.9);
  trace.rotation.y = -led.position.x * 0.25;
  world.add(trace);

  leds.push({ bit: 7 - i, material });
}

// リングバッファ（8 マス）と、その上を回る 1 バイト
const RING_Y = 2.2;
const RING_R = 1.5;
const cells = [];
for (let i = 0; i < 8; i++) {
  const angle = (i / 8) * Math.PI * 2;
  const cell = box(0.5, 0.36, 0.5, 0x1c2433);
  cell.position.set(Math.cos(angle) * RING_R, RING_Y, Math.sin(angle) * RING_R);
  cell.rotation.y = -angle;
  world.add(cell);
  cells.push(cell);
}
const packet = box(0.34, 0.34, 0.34, 0xffcf5a, { emissive: 0xffaa00, emissiveIntensity: 0.9 });
const packetLight = new THREE.PointLight(0xffcf5a, 3, 3.5);
world.add(packet, packetLight);

// --- スクロール量と画面サイズ --------------------------------------------

let scrollRatio = 0;
function readScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  scrollRatio = max > 0 ? window.scrollY / max : 0;
}
window.addEventListener("scroll", readScroll, { passive: true });

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.zoom = w < h ? 0.6 : 1;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

// --- 描画 -----------------------------------------------------------------

const clock = new THREE.Clock();
let shownRatio = 0;

function update() {
  const time = reduceMotion ? 0 : clock.getElapsedTime();
  shownRatio += (scrollRatio - shownRatio) * 0.06;

  // カメラは基板のまわりを回る。スクロールで半周、時間でもゆっくり回る
  const angle = -0.6 + shownRatio * Math.PI + time * 0.04;
  const radius = 11;
  camera.position.set(Math.sin(angle) * radius, 6.5 - shownRatio * 2, Math.cos(angle) * radius);
  // PC では文章が左に来るので、基板を右寄りに写す（見る場所を左へずらす）
  const shiftX = camera.aspect > 1 ? -2.4 : 0;
  camera.position.x += shiftX * Math.cos(angle);
  camera.position.z -= shiftX * Math.sin(angle);
  camera.lookAt(shiftX * Math.cos(angle), 0.8, -shiftX * Math.sin(angle));

  // LED: 2 進数カウンター
  const counter = Math.floor(time * 2) & 0xff;
  for (const led of leds) {
    const on = (counter >> led.bit) & 1;
    led.material.emissiveIntensity = on ? 2 : 0;
  }

  // 1 バイトがリングを回る。いるマスだけ光らせる
  const slot = Math.floor(time * 1.5) % 8;
  const a = (slot / 8) * Math.PI * 2;
  packet.position.set(Math.cos(a) * RING_R, RING_Y + 0.42, Math.sin(a) * RING_R);
  packet.rotation.y = time;
  packetLight.position.copy(packet.position);
  cells.forEach((cell, i) => cell.material.color.set(i === slot ? 0x6b5a2a : 0x1c2433));

  renderer.render(scene, camera);
  requestAnimationFrame(update);
}

resize();
readScroll();
shownRatio = scrollRatio;
update();
