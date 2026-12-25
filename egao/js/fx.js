// 開封の演出: 紙ふぶき・音・振動
// どれも「なくても困らない」ものなので、使えない環境では黙って何もしない。

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// --- 紙ふぶき ---------------------------------------------------------------

export function confetti(canvas, colors) {
  if (reduceMotion()) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.width = Math.round(window.innerWidth * dpr);
  const H = canvas.height = Math.round(window.innerHeight * dpr);
  canvas.hidden = false;

  // 画面中央やや上から、上向きに噴き出して落ちてくる
  const pieces = [];
  for (let i = 0; i < 110; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const speed = (7 + Math.random() * 13) * dpr;
    pieces.push({
      x: W / 2, y: H * 0.42,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      w: (6 + Math.random() * 7) * dpr, h: (8 + Math.random() * 9) * dpr,
      rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.4,
      color: colors[i % colors.length],
      round: Math.random() < 0.3,
    });
  }

  const start = performance.now(), LIFE = 2800;
  let prev = start;
  const frame = now => {
    const age = now - start;
    const step = Math.min(2.5, (now - prev) / 16.7);   // 60fps を 1 とした進み
    prev = now;
    ctx.clearRect(0, 0, W, H);
    if (age > LIFE) {
      canvas.hidden = true;
      return;
    }
    ctx.globalAlpha = Math.min(1, (LIFE - age) / 600);
    for (const p of pieces) {
      p.vy += 0.42 * dpr * step;          // 重力
      p.vx *= 0.985; p.vy *= 0.985;       // 空気抵抗
      p.x += p.vx * step; p.y += p.vy * step;
      p.rot += p.spin * step;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 紙がひらひら裏返るように、縦の長さを周期的に縮める
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.7)));
      }
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// --- 音 ---------------------------------------------------------------------

let audio = null;

// ブラウザは、ユーザーの操作（タップ）の中でしか音の準備をさせてくれない。
// 音のスイッチを入れたタップの中で、これを呼んでおく。
export function armSound() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
  } catch {
    audio = null;
  }
}

// ベルのような、短いやさしい和音
export function chime() {
  if (!audio) return;
  const now = audio.currentTime;
  [[880, 0], [1318.5, 0.09], [1760, 0.18]].forEach(([freq, delay]) => {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, now + delay);
    gain.gain.linearRampToValueAtTime(0.16, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.1);
    osc.connect(gain).connect(audio.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 1.2);
  });
}

// --- 振動 -------------------------------------------------------------------

export function buzz(pattern) {
  try {
    navigator.vibrate?.(pattern);   // iPhone は非対応。その場合は何も起きない
  } catch {
    // 何もしない
  }
}
