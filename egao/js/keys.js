// 表情の鍵（どの表情で手紙が開くか）と、その判定
// 入力は MediaPipe Face Landmarker の出力:
//   - 52 種類の表情パラメータ（ブレンドシェイプ。0〜1）
//   - 478 点の顔ランドマーク
// 方針:
//   1. 「開かない」より「開きやすい」ほうへ倒す。鍵は遊びなので、開けられないことが一番の失敗。
//   2. 1 フレームで決めず、ゲージに「ためる」。ノイズに強く、相手にも手応えが伝わる。
//   3. 時間がたつほど判定を少しずつ甘くする（ease）。どんな顔の人でも最後は開く。
//   4. 実測して使えなかった信号は使わない（頬ふくらまし・鼻のしわ・あご出しは、どの顔でもほぼ 0 だった）。
// このファイルは DOM にもカメラにも触らない。数値だけを受け取るので Node でそのままテストできる。

// code は手紙のリンクに書き込む番号。あとから並べ替えると昔のリンクが壊れるので、追加は末尾にだけ行う。
export const KEYS = [
  { code: 0, id: "smile", emoji: "😊" },
  { code: 1, id: "laugh", emoji: "😆" },
  { code: 2, id: "wink", emoji: "😉" },
  { code: 3, id: "surprise", emoji: "😮" },
  { code: 4, id: "kiss", emoji: "😗" },
  { code: 5, id: "sleep", emoji: "😌" },
  { code: 6, id: "hen", emoji: "🤪" },
  { code: 7, id: "two", emoji: "🧑‍🤝‍🧑" },
];

export const WINKS_NEEDED = 3;

export function keyByCode(code) {
  return KEYS.find(k => k.code === code) || KEYS[0];   // 知らない番号は「えがお」として扱う
}

export function keyById(id) {
  return KEYS.find(k => k.id === id) || KEYS[0];
}

// --- 数値の道具 -------------------------------------------------------------

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
// lo 以下を 0、hi 以上を 1 にして、あいだを直線でつなぐ
const norm = (v, lo, hi) => clamp01((v - lo) / (hi - lo));
const mix = (a, b, t) => a + (b - a) * t;

// --- 特徴量 -----------------------------------------------------------------

// 顔ランドマークの番号（MediaPipe Face Mesh の定義）。Left / Right は本人から見た左右。
const LM = {
  top: 10, chin: 152, sideR: 234, sideL: 454,
  lipUpper: 13, lipLower: 14,
  eyeR: [33, 133, 159, 145],    // [目尻, 目頭, 上まぶた, 下まぶた]
  eyeL: [263, 362, 386, 374],
};

// 変顔スコア。「ふつうの顔や、ふつうの笑顔ではあまり出ない動き」を足し合わせる。1 つでも大きく出れば開く。
// しきい値は、顔写真およそ 260 枚を「動画として」読ませたときの分布を見て、普通の顔の上位数 % より外側に置いた。
// （写真として 1 枚だけ読むと左右の差が大きめに出る。その値で決めたら、実際のカメラでは開きにくくなった）
function henScore(g, open) {
  const asym = Math.max(                       // 口の左右非対称
    Math.abs(g("mouthSmileLeft") - g("mouthSmileRight")),
    Math.abs(g("mouthLowerDownLeft") - g("mouthLowerDownRight")) * 0.6,
    Math.abs(g("mouthUpperUpLeft") - g("mouthUpperUpRight")) * 0.6,
    Math.abs(g("mouthFrownLeft") - g("mouthFrownRight")));
  const shift = Math.max(g("mouthLeft"), g("mouthRight"), g("jawLeft"), g("jawRight"));   // 口やあごを横にずらす
  const cross = Math.min(g("eyeLookInLeft"), g("eyeLookInRight"));                         // 寄り目
  const up = Math.min(g("eyeLookUpLeft"), g("eyeLookUpRight"));                            // 白目（上目）
  const shape = Math.max(                      // 口の変わった形（すぼめる・巻きこむ・への字）
    g("mouthFunnel"), g("mouthRollLower"), g("mouthRollUpper"), g("mouthClose"),
    (g("mouthFrownLeft") + g("mouthFrownRight")) * 0.75);
  const wink = Math.abs(g("eyeBlinkLeft") - g("eyeBlinkRight"));                           // 片目つぶり
  return norm(open, 0.09, 0.19)                // 口を大きく開ける（舌を出す・叫び顔）。変顔でいちばん多い
    + norm(asym, 0.22, 0.5) + norm(shift, 0.1, 0.3) + norm(cross, 0.25, 0.55) + norm(up, 0.6, 0.85) * 0.8
    + norm(shape, 0.3, 0.6) + norm(wink, 0.25, 0.5) * 0.8 + norm(g("mouthPucker"), 0.75, 1) * 0.6;
}

// blend: { 表情パラメータ名: 値 }、point(i): i 番目のランドマークの [x, y]（ピクセル）、frameWidth: 映像の幅
export function extractFeatures(blend, point, frameWidth) {
  const g = name => blend[name] || 0;
  const dist = (i, j) => {
    const a = point(i), b = point(j);
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const faceH = dist(LM.top, LM.chin) || 1;
  const faceW = dist(LM.sideR, LM.sideL) || 1;
  // EAR（目の縦横比）。目を閉じると 0 に近づく
  const ear = ([outer, inner, upper, lower]) => dist(upper, lower) / (dist(outer, inner) || 1);

  // 口の開きは「上下の唇のすき間 ÷ 顔の高さ」で測る。
  // 表情パラメータの jawOpen は、大きく口を開けて笑っている顔で 0.06 しか出ないことがあった（実測）。
  const open = dist(LM.lipUpper, LM.lipLower) / faceH;

  const smileL = g("mouthSmileLeft"), smileR = g("mouthSmileRight");
  return {
    smile: (smileL + smileR) / 2,
    smileL, smileR,
    open,
    pucker: g("mouthPucker"),
    blinkL: g("eyeBlinkLeft"), blinkR: g("eyeBlinkRight"),
    earL: ear(LM.eyeL), earR: ear(LM.eyeR),
    squint: (g("eyeSquintLeft") + g("eyeSquintRight")) / 2,
    hen: henScore(g, open),
    size: frameWidth ? faceW / frameWidth : 1,   // 画面の幅に対する顔の幅
  };
}

// --- 目の閉じ具合 -----------------------------------------------------------

// 目の開き方は人によって大きく違う（細い目は、開いていても EAR が小さい）。
// そこで「その人が目を開けているときの EAR」を追いかけ、そこからの比でも閉じ具合を見る。
const EAR_START = 0.27;

function eyeClosed(blink, ear, ref) {
  return Math.max(norm(blink, 0.35, 0.55), norm(1 - ear / ref, 0.45, 0.7));
}

function isWink(f, cL, cR, e) {
  const hi = Math.max(cL, cR), lo = Math.min(cL, cR);
  if (hi >= mix(0.6, 0.5, e) && hi - lo >= mix(0.35, 0.25, e)) return true;
  return Math.abs(f.blinkL - f.blinkR) >= mix(0.25, 0.18, e) && Math.max(f.blinkL, f.blinkR) >= 0.4;
}

// --- 鍵ごとの「いまの一致度」（0〜1） ------------------------------------------

// e は「甘さ」（0 = ふつう、1 = いちばん甘い）
const LEVEL = {
  smile: (f, e) => norm(f.smile, mix(0.35, 0.22, e), mix(0.8, 0.55, e)),
  laugh: (f, e) => Math.min(
    norm(f.smile, mix(0.35, 0.25, e), mix(0.7, 0.5, e)),
    norm(f.open, mix(0.05, 0.03, e), mix(0.13, 0.09, e))),
  surprise: (f, e) => norm(f.open, mix(0.09, 0.06, e), mix(0.19, 0.13, e)),
  kiss: (f, e) => norm(f.pucker, mix(0.5, 0.35, e), mix(0.85, 0.65, e)),
  hen: (f, e) => norm(f.hen, mix(0.5, 0.3, e), mix(1.1, 0.7, e)),
};

// ゲージが満タンになるまでの秒数（一致度 1 のとき）と、やめたときに空になるまでの秒数
const PACE = {
  smile: [1.2, 3], laugh: [1.0, 3], surprise: [1.0, 3], kiss: [1.2, 3],
  hen: [1.4, 3], two: [1.5, 3], sleep: [3.0, 1.0], wink: [1, 1],
};

const EASE_AFTER = 8;    // 顔が映ってからこの秒数たっても開かなければ、甘くし始める
const EASE_SPAN = 10;    // そこからこの秒数かけて、いちばん甘くする
const TOO_SMALL = 0.14;  // 顔の幅が画面の 14% より小さいときは「近づいて」と伝える

// --- 開封の進行役 -----------------------------------------------------------

export class Unlocker {
  constructor(keyId) {
    this.key = keyById(keyId);
    this.progress = 0;       // 0〜1。1 になったら開く
    this.level = 0;          // いまの一致度（なめらかにした値）
    this.seen = 0;           // 顔が映っていた合計秒数
    this.done = false;
    this.winks = 0;
    this._winkOn = false;
    this._winkHold = 0;
    this._winkGap = 1;
    this._earRef = { L: EAR_START, R: EAR_START };
    // 開封レポート用。いちばん良い瞬間の値を覚えておく
    this.stats = { seconds: 0, peak: 0, smile: 0, smileL: 0, smileR: 0, open: 0, squint: 0, winks: 0 };
  }

  get ease() {
    return clamp01((this.seen - EASE_AFTER) / EASE_SPAN);
  }

  // faces: extractFeatures の結果の配列（大きい顔から順）、dt: 前回からの秒数
  update(faces, dt) {
    if (this.done) return this._state("done");
    // 1 コマぶんの時間には上限を置く（処理が止まって時間が飛んだときに、一気に進まないように）。
    // 経過時間は 1 秒まで、ゲージを進める時間は 0.4 秒まで数える。
    // 遅い端末（1 秒に 3 コマほど）でも、実際の時間とほぼ同じ速さでゲージが進む
    const real = Math.min(Math.max(dt, 0), 1);
    dt = Math.min(real, 0.4);

    if (!faces.length) {
      this._settle(0, dt);
      return this._state("noFace");
    }
    this.seen += real;
    const f = faces[0], e = this.ease, id = this.key.id;

    // 目の基準値を更新する。開く方向にはすばやく、閉じる方向にはゆっくり追従させる
    for (const side of ["L", "R"]) {
      const ear = side === "L" ? f.earL : f.earR, ref = this._earRef[side];
      const next = ref + (ear - ref) * Math.min(1, dt / (ear > ref ? 0.3 : 20));
      this._earRef[side] = Math.min(0.45, Math.max(0.14, next));
    }
    const cL = eyeClosed(f.blinkL, f.earL, this._earRef.L);
    const cR = eyeClosed(f.blinkR, f.earR, this._earRef.R);

    let level = 0, hint = "go";
    if (id === "wink") {
      this._countWink(isWink(f, cL, cR, e), dt);
      this.progress = Math.min(1, this.winks / WINKS_NEEDED);
      level = this._winkOn ? 1 : 0;
    } else {
      if (id === "sleep") level = Math.min(cL, cR) >= mix(0.6, 0.45, e) ? 1 : 0;
      else if (id === "two") {
        if (faces.length < 2) hint = "needTwo";
        else level = Math.min(LEVEL.smile(faces[0], e), LEVEL.smile(faces[1], e));
      } else level = LEVEL[id](f, e);
      this._settle(level, dt);
    }
    if (hint === "go" && f.size < TOO_SMALL) hint = "closer";

    this._remember(f, level);
    if (this.progress >= 1) {
      this.done = true;
      this.stats.seconds = this.seen;
      this.stats.winks = this.winks;
      return this._state("done");
    }
    return this._state(this.level > 0.05 && hint === "go" ? "good" : hint);
  }

  // ゲージを進める／戻す
  _settle(level, dt) {
    const [fill, drain] = PACE[this.key.id];
    this.level += (level - this.level) * (1 - Math.exp(-dt / 0.12));   // 0.12 秒ぶんの平均でなめらかにする
    if (this.level > 0.05) this.progress = Math.min(1, this.progress + (this.level * dt) / fill);
    else this.progress = Math.max(0, this.progress - dt / drain);
  }

  // ウインクは「回数」で数える。まばたき（両目）は左右差が出ないので数えられない
  _countWink(winking, dt) {
    if (winking) {
      this._winkHold += dt;
      // 0.08 秒以上続き、前のウインクから 0.15 秒以上あいていたら 1 回
      if (!this._winkOn && this._winkHold >= 0.08 && this._winkGap >= 0.15) {
        this._winkOn = true;
        this.winks++;
      }
    } else {
      if (this._winkOn) this._winkGap = 0;
      this._winkOn = false;
      this._winkHold = 0;
      this._winkGap += dt;
    }
    this.level = this._winkOn ? 1 : 0;
  }

  _remember(f, level) {
    const s = this.stats;
    if (level >= s.peak) s.peak = level;
    if (f.smile >= s.smile) {
      s.smile = f.smile; s.smileL = f.smileL; s.smileR = f.smileR; s.squint = f.squint;
    }
    if (f.open > s.open) s.open = f.open;
  }

  _state(hint) {
    return { progress: this.progress, level: this.level, hint, done: this.done, winks: this.winks };
  }
}

// --- 写真 1 枚での判定（カメラが使えない環境の代わりの道） --------------------------

export function judgeStill(keyId, faces) {
  const id = keyById(keyId).id;
  const e = 0.5;   // 撮り直しは手間なので、最初から少し甘めにする
  if (!faces.length) return { ok: false, hint: "noFace" };
  const f = faces[0];
  if (id === "two") {
    if (faces.length < 2) return { ok: false, hint: "needTwo" };
    return { ok: Math.min(LEVEL.smile(faces[0], e), LEVEL.smile(faces[1], e)) >= 0.4, hint: "more" };
  }
  const cL = eyeClosed(f.blinkL, f.earL, EAR_START), cR = eyeClosed(f.blinkR, f.earR, EAR_START);
  if (id === "sleep") return { ok: Math.min(cL, cR) >= 0.5, hint: "more" };
  if (id === "wink") return { ok: isWink(f, cL, cR, e), hint: "more" };
  return { ok: LEVEL[id](f, e) >= 0.5, hint: "more" };
}

// --- 開封レポート -----------------------------------------------------------

// 開封できた瞬間の笑顔を、6 つのタイプに分ける（占いではなく、測った値のまとめ）
export function smileType(stats) {
  const asym = Math.abs(stats.smileL - stats.smileR);
  if (asym >= 0.14) return "oneSide";                              // 片方の口角が上がる
  if (stats.seconds <= 1.6) return "instant";                      // あっという間に開いた
  if (stats.smile >= 0.8 && stats.open >= 0.09) return "sun";      // 口を開けて全力で笑う
  if (stats.squint >= 0.6 && stats.smile >= 0.6) return "eyes";    // 目まで笑う
  if (stats.smile >= 0.8) return "bloom";                          // にっこり満開
  return "shy";                                                    // ひかえめ
}

export function smileScore(stats) {
  return Math.round(clamp01(stats.smile) * 100);
}
