// 共有・保存用の画像を Canvas で描く
// 画面の HTML をそのまま画像にする方法はブラウザにないので、同じ見た目を Canvas で描き直している。

const UI = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif';
const HAND = '"Klee One", "Hiragino Maru Gothic ProN", "Yu Mincho", serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const INK = "#3b2b24", MUTED = "#7a6257", SEAL = "#d9442f", SEAL_DEEP = "#a92d1d", CREAM = "#fbf1e3", PAPER = "#fffaf2";

// Web フォントは「使う文字の分だけ」読み込まれる。描く前に、その文字の分を読み込んでおく
async function ready(text) {
  if (!document.fonts?.load) return;
  const wait = Promise.all([
    document.fonts.load(`900 40px ${UI}`, text),
    document.fonts.load(`700 40px ${UI}`, text),
    document.fonts.load(`600 40px ${HAND}`, text),
  ]);
  // フォントが取れなくても、端末のフォントで描いて先へ進む
  await Promise.race([wait, new Promise(r => setTimeout(r, 2500))]).catch(() => {});
}

function makeCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext("2d")];
}

function background(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, CREAM);
  g.addColorStop(1, "#f6dfcc");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = "rgba(120, 70, 40, 0.2)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = PAPER;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

// 封ろう（赤い丸）と、その上の絵文字
function seal(ctx, cx, cy, r, emoji) {
  ctx.save();
  ctx.shadowColor = "rgba(120, 30, 15, 0.35)";
  ctx.shadowBlur = r * 0.3;
  ctx.shadowOffsetY = r * 0.1;
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#ef6a52");
  g.addColorStop(0.6, SEAL);
  g.addColorStop(1, SEAL_DEEP);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `${r * 0.95}px ${EMOJI}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emoji, cx, cy + r * 0.06);
}

// 幅におさまるように折り返す。日本語は単語の区切りがないので 1 文字ずつ、英語は単語ごとに送る
function wrap(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text).split("\n")) {
    const tokens = /[\u3000-\u9fff\uff00-\uffef]/.test(para) ? Array.from(para) : para.match(/\S+\s*/g) || [""];
    let line = "";
    for (const tok of tokens) {
      if (line && ctx.measureText(line + tok).width > maxWidth) {
        lines.push(line.trimEnd());
        line = tok;
      } else line += tok;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function brandLine(ctx, w, y, brand, foot) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  ctx.font = `900 44px ${UI}`;
  ctx.fillText(brand, w / 2, y);
  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${UI}`;
  ctx.fillText(foot, w / 2, y + 46);
}

// --- 開封レポートの画像（顔は入らない） ---------------------------------------

// o: { emoji, label, score, unit, title, desc, time, brand, foot }
export async function resultCard(o) {
  await ready([o.label, o.title, o.desc, o.time, o.brand, o.foot, o.unit, "0123456789."].join(""));
  const W = 1080, H = 1080;
  const [canvas, ctx] = makeCanvas(W, H);
  background(ctx, W, H);
  panel(ctx, 70, 150, W - 140, 730, 44);
  seal(ctx, W / 2, 160, 96, o.emoji);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let y = 330;
  if (o.score !== null) {
    ctx.fillStyle = MUTED;
    ctx.font = `700 34px ${UI}`;
    ctx.fillText(o.label, W / 2, y);
    y += 190;
    ctx.fillStyle = SEAL;
    ctx.font = `900 210px ${UI}`;
    const num = String(o.score);
    const numW = ctx.measureText(num).width;
    ctx.fillText(num, W / 2 - 24, y);
    ctx.fillStyle = INK;
    ctx.font = `700 44px ${UI}`;
    ctx.textAlign = "left";
    ctx.fillText(o.unit, W / 2 - 24 + numW / 2 + 12, y);
    ctx.textAlign = "center";
    y += 96;
  } else y += 110;

  ctx.fillStyle = INK;
  ctx.font = `900 62px ${UI}`;
  for (const line of wrap(ctx, o.title, W - 280)) {
    ctx.fillText(line, W / 2, y);
    y += 78;
  }
  if (o.desc) {
    ctx.fillStyle = MUTED;
    ctx.font = `500 34px ${UI}`;
    y += 4;
    for (const line of wrap(ctx, o.desc, W - 300)) {
      ctx.fillText(line, W / 2, y);
      y += 50;
    }
  }
  if (o.time) {
    ctx.fillStyle = INK;
    ctx.font = `700 38px ${UI}`;
    ctx.fillText(o.time, W / 2, 824);
  }
  brandLine(ctx, W, 968, o.brand, o.foot);
  return canvas;
}

// --- 開封の瞬間（ポラロイド風） ----------------------------------------------

export async function polaroid(photo, caption, brand) {
  await ready(caption + brand);
  const W = 1080, H = 1320;
  const [canvas, ctx] = makeCanvas(W, H);
  background(ctx, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.025);   // ほんの少し傾けて、手で置いた写真のように
  ctx.translate(-W / 2, -H / 2);
  ctx.shadowColor = "rgba(90, 50, 30, 0.28)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(90, 90, 900, 1130);
  ctx.shadowColor = "transparent";
  ctx.drawImage(photo, 140, 140, 800, 800);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 46px ${HAND}`;
  ctx.fillText(caption, W / 2, 1050);
  ctx.fillStyle = MUTED;
  ctx.font = `900 36px ${UI}`;
  ctx.fillText(brand, W / 2, 1146);
  ctx.restore();
  return canvas;
}

// --- 印刷や保存に使う QR カード ----------------------------------------------

// qr: qrcode-generator の結果（getModuleCount / isDark を持つ）
export async function qrCard(qr, o) {
  await ready(o.caption + o.scan + o.brand + o.foot);
  const W = 1080, H = 1350;
  const [canvas, ctx] = makeCanvas(W, H);
  background(ctx, W, H);
  panel(ctx, 110, 250, 860, 860, 44);
  seal(ctx, W / 2, 250, 84, o.emoji);

  // QR は白い余白（クワイエットゾーン）がないと読み取れない。周囲に 4 セル分を空ける
  const n = qr.getModuleCount(), box = 700;
  const cell = Math.floor(box / (n + 8));
  const size = cell * n, x0 = Math.round((W - size) / 2), y0 = 250 + Math.round((860 - size) / 2) + 20;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x0 - cell * 4, y0 - cell * 4, size + cell * 8, size + cell * 8);
  ctx.fillStyle = "#1d1512";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  ctx.font = `900 50px ${UI}`;
  let y = 120;
  for (const line of wrap(ctx, o.caption, W - 200)) {
    ctx.fillText(line, W / 2, y);
    y += 62;
  }
  ctx.fillStyle = MUTED;
  ctx.font = `500 32px ${UI}`;
  ctx.fillText(o.scan, W / 2, 1176);
  brandLine(ctx, W, 1258, o.brand, o.foot);
  return canvas;
}

// 画面に出す小さな QR（余白つき）
export function drawQr(canvas, qr) {
  const n = qr.getModuleCount();
  const cell = Math.max(2, Math.floor(560 / (n + 8)));
  const size = cell * (n + 8);
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#1d1512";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
}
