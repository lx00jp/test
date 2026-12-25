// 共有カード画像（OGP）と iPhone 用アイコンを、tools/cards.html から作り直す。
//
// 使い方（egao/ で）:
//   npm i --no-save playwright && npx playwright install chromium   ← 最初の 1 回だけ
//   node tools/make-images.mjs
//
// サイト本体は、このスクリプトも Playwright も使わない（画像を作り直すときにだけ必要）。
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const pageUrl = new URL("./cards.html", import.meta.url).href;
const outPath = id => fileURLToPath(new URL(`../img/${id}.png`, import.meta.url));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(pageUrl);
  await page.evaluate(() => document.fonts.ready);
  // フォントを読めていないと、別の書体のまま画像ができてしまう。確かめてから撮る
  const fontReady = await page.evaluate(() => document.fonts.check('900 78px "Zen Maru Gothic"', "笑わないと読めない手紙が届いています"));
  if (!fontReady) throw new Error("フォント（Zen Maru Gothic）を読み込めませんでした。通信を確かめて、もう一度実行してください。");

  for (const id of ["og", "og-letter", "og-letter-en", "apple-touch-icon"]) {
    await page.locator("#" + id).screenshot({ path: outPath(id) });
    console.log(`img/${id}.png`);
  }
} finally {
  await browser.close();
}
