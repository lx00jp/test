// 表情の鍵の判定テスト（実行: node --test egao/tests/）
// カメラは使わず、「表情の数値がこう動いたら、こうなるはず」を確かめる。
// 数値の目安は、顔写真およそ 260 枚で実測した値（無表情の笑顔度 0.0〜0.2、はっきりした笑顔 0.6〜0.97 など）。
import test from "node:test";
import assert from "node:assert/strict";
import { KEYS, WINKS_NEEDED, Unlocker, extractFeatures, judgeStill, smileType, smileScore, keyByCode } from "../js/keys.js";

const DT = 0.05;   // 毎秒 20 回の判定を想定

// 無表情の顔。ここから一部の値だけ変えて、いろいろな表情を作る
function face(over = {}) {
  return {
    smile: 0.05, smileL: 0.05, smileR: 0.05, open: 0.01, pucker: 0.02,
    blinkL: 0.1, blinkR: 0.1, earL: 0.3, earR: 0.3, squint: 0.2, hen: 0, size: 0.4, ...over,
  };
}
const smiling = (v = 0.9) => face({ smile: v, smileL: v, smileR: v, squint: 0.5 });
const eyesShut = face({ blinkL: 0.65, blinkR: 0.65, earL: 0.07, earR: 0.07 });
const winking = face({ blinkL: 0.62, blinkR: 0.15, earL: 0.08, earR: 0.28 });

// 同じ顔を seconds 秒間見せ続ける。開いたらその時刻（秒）を返す
function hold(unlocker, faces, seconds) {
  for (let t = DT; t <= seconds + 1e-9; t += DT) {
    if (unlocker.update(faces, DT).done) return t;
  }
  return null;
}

test("鍵の番号は変えない（昔のリンクが別の鍵になってしまうため）", () => {
  assert.deepEqual(KEYS.map(k => [k.code, k.id]), [
    [0, "smile"], [1, "laugh"], [2, "wink"], [3, "surprise"], [4, "kiss"], [5, "sleep"], [6, "hen"], [7, "two"],
  ]);
  assert.equal(keyByCode(99).id, "smile");   // 知らない番号でも開けられるようにする
});

test("えがお: 無表情のままでは 30 秒たっても開かない", () => {
  assert.equal(hold(new Unlocker("smile"), [face()], 30), null);
  assert.equal(hold(new Unlocker("smile"), [face({ smile: 0.2 })], 30), null);
});

test("えがお: はっきり笑えば 1〜2 秒で開く", () => {
  const t = hold(new Unlocker("smile"), [smiling(0.9)], 5);
  assert.ok(t >= 1.0 && t <= 2.0, "開くまで " + t + " 秒");
});

test("えがお: ひかえめな笑顔でも開くが、時間がかかる", () => {
  const big = hold(new Unlocker("smile"), [smiling(0.9)], 10);
  const mild = hold(new Unlocker("smile"), [smiling(0.5)], 10);
  assert.ok(mild !== null && mild > big, big + " 秒 → " + mild + " 秒");
});

test("えがお: ほんの少しの口角は最初は開かないが、粘ると判定が甘くなって開く", () => {
  const u = new Unlocker("smile");
  assert.equal(hold(u, [smiling(0.28)], 7), null);
  assert.ok(hold(u, [smiling(0.28)], 23) !== null);
});

test("笑うのをやめるとゲージは減る。顔が外れても減る", () => {
  const u = new Unlocker("smile");
  hold(u, [smiling()], 0.6);
  const before = u.progress;
  assert.ok(before > 0.2 && before < 1);
  hold(u, [face()], 1);
  assert.ok(u.progress < before);
  const mid = u.progress;
  hold(u, [], 1);
  assert.ok(u.progress < mid);
});

test("顔がないとき・遠いときは、その旨を知らせる", () => {
  const u = new Unlocker("smile");
  assert.equal(u.update([], DT).hint, "noFace");
  assert.equal(u.update([face({ size: 0.08 })], DT).hint, "closer");
  assert.equal(u.update([face()], DT).hint, "go");
  hold(u, [smiling()], 0.3);
  assert.equal(u.update([smiling()], DT).hint, "good");
});

test("処理が止まって時間が飛んでも、一気には開かない", () => {
  const u = new Unlocker("smile");
  u.update([smiling()], 0.05);
  assert.equal(u.update([smiling()], 60).done, false);
});

test("遅い端末（1 秒に 2〜3 コマ）でも、実際の時間とほぼ同じ速さで開く", () => {
  const fast = hold(new Unlocker("smile"), [smiling()], 5);
  // 1 秒に 3 コマ
  const slow = new Unlocker("smile");
  let t = 0;
  while (!slow.update([smiling()], 1 / 3).done) t += 1 / 3;
  assert.ok(t + 1 / 3 <= fast + 0.5, `20 コマ/秒で ${fast} 秒、3 コマ/秒で ${t + 1 / 3} 秒`);
  // 開封レポートの秒数は、実際にかかった時間を出す（1 秒に 2 コマなら、4 コマで 2 秒）
  const slower = new Unlocker("smile");
  let frames = 0;
  while (!slower.update([smiling()], 0.5).done) frames++;
  assert.equal(frames + 1, 4);
  assert.ok(Math.abs(slower.stats.seconds - 2) < 1e-9);
});

test("大笑い: 笑顔だけでは開かず、口を開けて笑うと開く", () => {
  assert.equal(hold(new Unlocker("laugh"), [smiling(0.9)], 6), null);
  assert.ok(hold(new Unlocker("laugh"), [face({ smile: 0.85, smileL: 0.85, smileR: 0.85, open: 0.2 })], 3) !== null);
});

test("びっくり: 口を大きく開けると開く。閉じた口では開かない", () => {
  assert.equal(hold(new Unlocker("surprise"), [face()], 30), null);
  assert.ok(hold(new Unlocker("surprise"), [face({ open: 0.22 })], 3) !== null);
});

test("ちゅー: 口をとがらせると開く", () => {
  assert.equal(hold(new Unlocker("kiss"), [face({ pucker: 0.3 })], 7), null);
  assert.ok(hold(new Unlocker("kiss"), [face({ pucker: 0.95 })], 3) !== null);
});

test("変顔: ふつうの笑顔では開かず、変顔スコアが高いと開く", () => {
  assert.equal(hold(new Unlocker("hen"), [smiling(0.9)], 30), null);
  assert.ok(hold(new Unlocker("hen"), [face({ hen: 1.4 })], 3) !== null);
});

test("目をつぶる: 3 秒ほど閉じていると開く。まばたきでは開かない", () => {
  const u = new Unlocker("sleep");
  hold(u, [face()], 1);                       // まず目を開けた顔を見せる
  const t = hold(u, [eyesShut], 5);
  assert.ok(t >= 2.5 && t <= 4, "開くまで " + t + " 秒");

  const blinker = new Unlocker("sleep");
  for (let i = 0; i < 20; i++) {              // 0.15 秒のまばたきを 20 回
    assert.equal(hold(blinker, [eyesShut], 0.15), null);
    assert.equal(hold(blinker, [face()], 0.6), null);
  }
});

test("ウインク: " + WINKS_NEEDED + " 回で開く", () => {
  const u = new Unlocker("wink");
  hold(u, [face()], 0.5);
  for (let i = 1; i <= WINKS_NEEDED; i++) {
    hold(u, [winking], 0.25);
    assert.equal(u.winks, i);
    if (i < WINKS_NEEDED) assert.equal(hold(u, [face()], 0.4), null);
  }
  assert.equal(u.done, true);
});

test("ウインク: 両目のまばたきや、つぶりっぱなしは数えない", () => {
  const u = new Unlocker("wink");
  for (let i = 0; i < 10; i++) {
    hold(u, [eyesShut], 0.15);
    hold(u, [face()], 0.4);
  }
  assert.equal(u.winks, 0);
  hold(u, [winking], 5);                      // 片目をつぶったままでも 1 回
  assert.equal(u.winks, 1);
});

test("ウインク: 目が細い人でも、左右の差があれば数える", () => {
  const u = new Unlocker("wink");
  const narrow = face({ blinkL: 0.42, blinkR: 0.42, earL: 0.16, earR: 0.16 });
  hold(u, [narrow], 1);
  assert.equal(u.winks, 0);
  hold(u, [face({ blinkL: 0.68, blinkR: 0.44, earL: 0.06, earR: 0.15 })], 0.3);
  assert.equal(u.winks, 1);
});

test("ふたりで: ひとりでは開かず、ふたりとも笑うと開く", () => {
  const u = new Unlocker("two");
  assert.equal(u.update([smiling()], DT).hint, "needTwo");
  assert.equal(hold(u, [smiling()], 5), null);
  assert.equal(hold(u, [smiling(), face()], 5), null);          // 片方だけ笑っている
  assert.ok(hold(u, [smiling(), smiling(0.8)], 4) !== null);
});

test("写真 1 枚での判定", () => {
  assert.equal(judgeStill("smile", [smiling(0.8)]).ok, true);
  assert.equal(judgeStill("smile", [face()]).ok, false);
  assert.equal(judgeStill("smile", []).hint, "noFace");
  assert.equal(judgeStill("wink", [winking]).ok, true);
  assert.equal(judgeStill("wink", [eyesShut]).ok, false);
  assert.equal(judgeStill("sleep", [eyesShut]).ok, true);
  assert.equal(judgeStill("sleep", [face()]).ok, false);
  assert.equal(judgeStill("two", [smiling()]).hint, "needTwo");
  assert.equal(judgeStill("two", [smiling(), smiling()]).ok, true);
  assert.equal(judgeStill("surprise", [face({ open: 0.2 })]).ok, true);
});

test("特徴量: 口のすき間と目の縦横比を、ランドマークの位置から計算する", () => {
  // 顔の高さ 200・幅 150 の、単純な顔。上下の唇が 40 離れていて、右目だけ閉じている
  const pts = {
    10: [100, 0], 152: [100, 200], 234: [25, 100], 454: [175, 100],
    13: [100, 140], 14: [100, 180],
    33: [50, 80], 133: [80, 80], 159: [65, 80], 145: [65, 81],
    263: [150, 80], 362: [120, 80], 386: [135, 75], 374: [135, 85],
  };
  const f = extractFeatures({ mouthSmileLeft: 0.8, mouthSmileRight: 0.6, mouthPucker: 0.1 }, i => pts[i], 300);
  assert.ok(Math.abs(f.smile - 0.7) < 1e-9);
  assert.ok(Math.abs(f.open - 0.2) < 1e-9);
  assert.ok(Math.abs(f.earL - 10 / 30) < 1e-9);
  assert.ok(f.earR < 0.05);
  assert.ok(Math.abs(f.size - 0.5) < 1e-9);
  assert.ok(Math.abs(f.hen - 1) < 1e-9);     // 口を大きく開けると、それだけで変顔スコアが 1 になる
  // 口の開きが半分くらい（すき間 28）なら、変顔スコアも半分
  const half = extractFeatures({}, i => (i === 14 ? [100, 168] : pts[i]), 300);
  assert.ok(Math.abs(half.open - 0.14) < 1e-9);
  assert.ok(Math.abs(half.hen - 0.5) < 1e-9);
});

test("開封レポート: 笑顔のタイプ分け", () => {
  const base = { seconds: 3, smile: 0.7, smileL: 0.7, smileR: 0.7, open: 0.02, squint: 0.3 };
  assert.equal(smileType(base), "shy");
  assert.equal(smileType({ ...base, smile: 0.9 }), "bloom");
  assert.equal(smileType({ ...base, smile: 0.9, open: 0.15 }), "sun");
  assert.equal(smileType({ ...base, squint: 0.7 }), "eyes");
  assert.equal(smileType({ ...base, seconds: 1.3 }), "instant");
  assert.equal(smileType({ ...base, smileL: 0.9, smileR: 0.6 }), "oneSide");
  assert.equal(smileScore({ smile: 0.934 }), 93);
});

test("開いたときに、開封までの秒数と一番の笑顔を記録している", () => {
  const u = new Unlocker("smile");
  hold(u, [face()], 1);
  hold(u, [smiling(0.6)], 0.5);
  hold(u, [smiling(0.95)], 5);
  assert.equal(u.done, true);
  assert.ok(u.stats.seconds > 1.5 && u.stats.seconds < 4);
  assert.equal(u.stats.smile, 0.95);
});
