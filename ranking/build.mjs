#!/usr/bin/env node
// 売れ筋ランキングサイトを作るスクリプト（外部ライブラリなし・Node.js 20 以上）。
//
//   node ranking/build.mjs                    楽天の API から取得して ranking/dist/ にサイトを作る
//   node ranking/build.mjs --fixtures <dir>   API を呼ばず、<dir> のサンプル応答で作る（表示確認用。検索エンジンには載らない設定になる）
//
// 環境変数
//   SITE_URL             公開先の URL（例: https://example.pages.dev）。canonical・サイトマップ・API の Referer に使う
//   RAKUTEN_APP_ID       楽天ウェブサービスの Application ID
//   RAKUTEN_ACCESS_KEY   楽天ウェブサービスの Access Key
//   RAKUTEN_AFFILIATE_ID 楽天アフィリエイト ID（なくても動くが、リンクが紹介料の入らない通常リンクになる）
//   GOOGLE_SITE_VERIFICATION  Google Search Console の確認用コード（任意）
//
// 取得したデータはリポジトリに保存しない。毎回 API から取り直して、できあがった HTML だけを公開する。

import { readFile, writeFile, mkdir, rm, cp } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEFAULT_ENDPOINTS, fetchList, normalizeItems, titleMismatch } from "./lib/rakuten.mjs";
import { renderListPage, renderHome, renderAbout, renderNotFound, renderSitemap, renderRobots } from "./lib/render.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIN_ITEMS = 5;   // これより少ない結果しか返らなかったリストは、公開しない

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class BuildError extends Error {}

/** SITE_URL を「https://host」または「https://host/path」の形（末尾スラッシュなし）にそろえる */
export function normalizeSiteUrl(value) {
  let u;
  try {
    u = new URL(String(value || "").trim());
  } catch {
    throw new BuildError("SITE_URL が設定されていないか、URL として読めません（例: https://example.pages.dev）");
  }
  if (u.protocol !== "https:" && u.hostname !== "localhost") throw new BuildError("SITE_URL は https:// で始まる URL にしてください");
  return (u.origin + u.pathname).replace(/\/+$/, "");
}

/** 設定ファイルの間違いを、公開前に見つける */
export function validateConfig(config) {
  const problems = [];
  if (!config.site || !config.site.name) problems.push("site.name がありません");
  const seen = new Set();
  for (const list of config.lists || []) {
    const id = list.slug || "(slug なし)";
    if (!/^[a-z0-9][a-z0-9-]*$/.test(list.slug || "")) problems.push(`${id}: slug は半角の英小文字・数字・ハイフンにしてください`);
    if (["about", "404"].includes(list.slug)) problems.push(`${id}: この slug はサイトが使っています`);
    if (seen.has(list.slug)) problems.push(`${id}: slug が重複しています`);
    seen.add(list.slug);
    if (!list.name) problems.push(`${id}: name がありません`);
    if (list.type === "search" && !list.keyword) problems.push(`${id}: type が search のときは keyword が必要です`);
    if (list.type !== "search" && list.type !== "ranking") problems.push(`${id}: type は ranking か search にしてください`);
  }
  if (!config.lists || config.lists.length === 0) problems.push("lists が空です");
  if (problems.length) throw new BuildError("設定ファイルに問題があります:\n  - " + problems.join("\n  - "));
}

async function readFixture(dir, list) {
  for (const name of [`${list.slug}.json`, `_${list.type}.json`]) {
    const file = path.join(dir, name);
    if (existsSync(file)) return JSON.parse(await readFile(file, "utf8"));
  }
  throw new Error(`サンプル応答がありません（${list.slug}.json または _${list.type}.json）`);
}

/**
 * サイト全体を作る。
 * @returns {{ built: {slug: string, count: number}[], failures: {slug: string, message: string}[] }}
 */
export async function build({
  config, siteUrl, cred = null, outDir, staticDir, fixturesDir = null,
  now = new Date(), verification = "", fetchImpl = fetch, sleep = wait, log = console.log,
}) {
  validateConfig(config);
  const base = normalizeSiteUrl(siteUrl);
  const sample = Boolean(fixturesDir);
  if (!sample && !(cred && cred.applicationId && cred.accessKey)) {
    throw new BuildError("RAKUTEN_APP_ID と RAKUTEN_ACCESS_KEY が設定されていません");
  }
  const endpoints = { ...DEFAULT_ENDPOINTS, ...(config.api && config.api.endpoints) };
  const intervalMs = (config.api && config.api.intervalMs) ?? 1100;   // 連続で呼びすぎないための間隔
  const apiCred = sample ? null : { ...cred, referer: base + "/" };

  // 1. 取得
  const entries = [];
  const failures = [];
  for (const [index, list] of config.lists.entries()) {
    try {
      if (!sample && index > 0) await sleep(intervalMs);
      const json = sample ? await readFixture(fixturesDir, list) : await fetchList(list, apiCred, { endpoints, fetchImpl, sleep });
      const mismatch = titleMismatch(list, json);
      if (mismatch) throw new Error(mismatch);
      const items = normalizeItems(json).slice(0, 30);
      if (items.length < MIN_ITEMS) throw new Error(`商品が ${items.length} 件しか取得できませんでした`);
      entries.push({ list, items });
      log(`ok   ${list.slug}: ${items.length} 件`);
    } catch (e) {
      failures.push({ slug: list.slug, message: e.message });
      log(`FAIL ${list.slug}: ${e.message}`);
    }
  }
  // 半分以上のリストが失敗したら、前回公開したサイトをそのまま残す（中途半端なサイトで上書きしない）
  if (entries.length === 0 || entries.length * 2 < config.lists.length) {
    throw new BuildError(`取得に成功したリストが ${entries.length} / ${config.lists.length} 件のため、サイトを作りませんでした`);
  }

  // 2. 書き出し
  const ctx = { site: config.site, siteUrl: base, lists: entries.map((e) => e.list), now, sample, verification };
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  if (staticDir && existsSync(staticDir)) await cp(staticDir, outDir, { recursive: true });

  const write = async (relative, content) => {
    const file = path.join(outDir, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  };
  const paths = ["/"];
  await write("index.html", renderHome(ctx, entries));
  for (const { list, items } of entries) {
    await write(path.join(list.slug, "index.html"), renderListPage(ctx, list, items));
    paths.push(`/${list.slug}/`);
  }
  await write(path.join("about", "index.html"), renderAbout(ctx));
  paths.push("/about/");
  await write("404.html", renderNotFound(ctx));
  await write("sitemap.xml", renderSitemap(ctx, paths));
  await write("robots.txt", renderRobots(ctx));

  return { built: entries.map((e) => ({ slug: e.list.slug, count: e.items.length })), failures };
}

// ---- コマンドとして実行されたとき ----

async function main(argv) {
  const fixturesAt = argv.indexOf("--fixtures");
  const fixturesDir = fixturesAt >= 0 ? path.resolve(argv[fixturesAt + 1] || "") : null;
  const config = JSON.parse(await readFile(path.join(HERE, "site.config.json"), "utf8"));
  const env = process.env;
  if (!fixturesDir && !env.RAKUTEN_AFFILIATE_ID) {
    console.log("注意: RAKUTEN_AFFILIATE_ID が未設定です。商品リンクは、紹介料の入らない通常のリンクになります。");
  }
  const result = await build({
    config,
    siteUrl: env.SITE_URL || (fixturesDir ? "http://localhost" : ""),
    cred: { applicationId: env.RAKUTEN_APP_ID, accessKey: env.RAKUTEN_ACCESS_KEY, affiliateId: env.RAKUTEN_AFFILIATE_ID },
    outDir: path.join(HERE, "dist"),
    staticDir: path.join(HERE, "static"),
    fixturesDir,
    verification: env.GOOGLE_SITE_VERIFICATION || "",
  });
  console.log(`\n${result.built.length} ページを作りました → ${path.join(HERE, "dist")}`);
  if (result.failures.length) {
    for (const f of result.failures) console.log(`::warning title=公開できなかったリスト::${f.slug}: ${f.message}`);
  }
  // GitHub Actions の実行結果ページに、件数だけの要約を出す（商品データそのものは出さない）
  if (env.GITHUB_STEP_SUMMARY) {
    const lines = ["### 売れ筋ランキングの更新", "", "| リスト | 結果 |", "|---|---|",
      ...result.built.map((b) => `| ${b.slug} | ${b.count} 件 |`),
      ...result.failures.map((f) => `| ${f.slug} | 失敗: ${f.message.replace(/\|/g, "/")} |`)];
    await writeFile(env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", { flag: "a" });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof BuildError ? `エラー: ${e.message}` : e);
    process.exit(1);
  });
}
