// node --test ranking/test/
// API は呼ばず、サンプル応答（fixtures/）と偽の fetch で確かめる。

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callApi, normalizeItems, titleMismatch, errorInBody, mask, ApiError } from "../lib/rakuten.mjs";
import { esc, clip, jst, summarize, renderListPage, renderHome, renderSitemap } from "../lib/render.mjs";
import { build, validateConfig, normalizeSiteUrl, BuildError } from "../build.mjs";
import { describeProject } from "../cloudflare-project.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, "fixtures");
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const config = await readJson(path.join(HERE, "..", "site.config.json"));
const rankingFixture = await readJson(path.join(FIXTURES, "_ranking.json"));
const CRED = { applicationId: "app-id-1234", accessKey: "pk_secret_5678", affiliateId: "aff-9999", referer: "https://example.pages.dev/" };
const noSleep = async () => {};

function response(status, body) {
  return { status, ok: status >= 200 && status < 300, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
}

// ---- 応答の読み取り ----

test("formatVersion 1（入れ子）と 2（平ら）のどちらの応答も読める", () => {
  const flat = normalizeItems(rankingFixture);
  const nested = normalizeItems({ Items: rankingFixture.Items.map((Item) => ({ Item })) });
  assert.equal(flat.length, 30);
  assert.deepEqual(nested, flat);
  assert.equal(flat[0].rank, 1);
  assert.equal(flat[0].isAffiliate, true);
  assert.match(flat[0].url, /^https:\/\/hb\.afl\.rakuten\.co\.jp\//);
});

test("画像は大きいサムネイルに指定し直し、オブジェクト形式でも読める", () => {
  const [a] = normalizeItems(rankingFixture);
  assert.match(a.image, /_ex=300x300$/);
  const [b] = normalizeItems({ Items: [{ itemName: "x", itemUrl: "http://item.rakuten.co.jp/s/1/", mediumImageUrls: [{ imageUrl: "http://thumbnail.image.rakuten.co.jp/a.jpg?_ex=128x128" }] }] });
  assert.equal(b.image, "https://thumbnail.image.rakuten.co.jp/a.jpg?_ex=300x300");
  assert.equal(b.url, "https://item.rakuten.co.jp/s/1/");   // http は https に直す
  assert.equal(b.isAffiliate, false);
});

test("楽天以外へのリンクや、名前のない商品は捨てる", () => {
  const items = normalizeItems({
    Items: [
      { itemName: "よそのサイト", itemUrl: "https://evil.example.com/x" },
      { itemName: "偽ドメイン", itemUrl: "https://rakuten.co.jp.evil.example/x" },
      { itemName: "スクリプト", itemUrl: "javascript:alert(1)" },
      { itemName: "", itemUrl: "https://item.rakuten.co.jp/s/1/" },
      { itemName: "正しい商品", itemUrl: "https://item.rakuten.co.jp/s/2/", mediumImageUrls: ["https://evil.example.com/a.jpg"] },
    ],
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "正しい商品");
  assert.equal(items[0].image, null);
  assert.equal(items[0].rank, 1);
});

test("想定外の応答では空の配列になる", () => {
  assert.deepEqual(normalizeItems(null), []);
  assert.deepEqual(normalizeItems({ Items: "x" }), []);
  assert.deepEqual(normalizeItems({ error: "wrong_parameter" }), []);
});

test("応答の中のエラーを形式を問わず拾う", () => {
  assert.equal(errorInBody({ error: "wrong_parameter", error_description: "specify valid applicationId" }), "wrong_parameter: specify valid applicationId");
  assert.match(errorInBody({ errors: { errorCode: 403, errorMessage: "REFERRER_MISSING" } }), /REFERRER_MISSING/);
  assert.equal(errorInBody({ Items: [] }), null);
});

test("ジャンル名が食い違うときだけ知らせる", () => {
  const list = { type: "ranking", genreId: 562637, expect: "家電" };
  assert.equal(titleMismatch(list, { title: "【楽天市場】ランキング市場 【家電】" }), null);
  assert.match(titleMismatch(list, { title: "【楽天市場】ランキング市場 【食品】" }), /一致しません/);
  assert.equal(titleMismatch(list, { title: "Ranking" }), null);          // ジャンル名のない形式は確認できないので通す
  assert.equal(titleMismatch({ type: "search", expect: "家電" }, { title: "【食品】" }), null);
});

// ---- API 呼び出し ----

test("API には ID・キー・Referer・Origin を付けて呼ぶ", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url: new URL(url), init }); return response(200, { Items: [] }); };
  await callApi("https://openapi.rakuten.co.jp/x/api/Y/1", { genreId: 100026, empty: "", none: undefined }, CRED, { fetchImpl, sleep: noSleep });
  const { url, init } = calls[0];
  assert.equal(url.searchParams.get("applicationId"), CRED.applicationId);
  assert.equal(url.searchParams.get("accessKey"), CRED.accessKey);
  assert.equal(url.searchParams.get("affiliateId"), CRED.affiliateId);
  assert.equal(url.searchParams.get("formatVersion"), "2");
  assert.equal(url.searchParams.get("genreId"), "100026");
  assert.equal(url.searchParams.has("empty"), false);
  assert.equal(url.searchParams.has("none"), false);
  assert.equal(init.headers.Referer, "https://example.pages.dev/");
  assert.equal(init.headers.Origin, "https://example.pages.dev");
});

test("429 はやり直し、エラーの文面にキーを出さない", async () => {
  let n = 0;
  const fetchImpl = async () => (++n < 3 ? response(429, "too many") : response(200, { ok: true }));
  assert.deepEqual(await callApi("https://openapi.rakuten.co.jp/a", {}, CRED, { fetchImpl, sleep: noSleep }), { ok: true });
  assert.equal(n, 3);

  const leaky = async (url) => response(403, `denied for ${url}`);
  await assert.rejects(callApi("https://openapi.rakuten.co.jp/a", {}, CRED, { fetchImpl: leaky, sleep: noSleep }), (e) => {
    assert.ok(e instanceof ApiError);
    assert.equal(e.status, 403);
    assert.ok(!e.message.includes(CRED.accessKey) && !e.message.includes(CRED.applicationId) && !e.message.includes(CRED.affiliateId));
    assert.match(e.message, /HTTP 403/);
    return true;
  });
  assert.equal(mask("key=pk_secret_5678&x", ["pk_secret_5678", ""]), "key=***&x");
});

// ---- 表示 ----

test("esc / clip / 日本時間の表記", () => {
  assert.equal(esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(clip("あいうえお", 3), "あいう…");
  assert.equal(clip("あい", 3), "あい");
  const t = jst(new Date("2026-12-24T21:05:00Z"));      // 日本時間では翌日の 06:05
  assert.equal(t.long, "2026年12月25日 06:05");
  assert.equal(t.short, "12月25日");
  assert.equal(t.isoDate, "2026-12-25");
  assert.equal(t.isoDateTime, "2026-12-25T06:05:00+09:00");
  assert.equal(jst(new Date("2026-12-24T15:00:00Z")).long, "2026年12月25日 00:00");
});

test("集計: 中央値・価格帯・ショップ", () => {
  const item = (price, shop, avg = 0, count = 0, free = true) => ({ price, shop, reviewAverage: avg, reviewCount: count, freeShipping: free });
  const s = summarize([item(500, "A", 4.6, 10), item(1000, "A", 4.0, 5), item(3000, "B", 0, 0, false), item(20000, "C", 4.5, 1)]);
  assert.equal(s.min, 500);
  assert.equal(s.max, 20000);
  assert.equal(s.median, 2000);
  assert.deepEqual(s.buckets.map((b) => b.count), [1, 1, 1, 1]);
  assert.equal(s.reviewedCount, 3);
  assert.equal(s.highCount, 2);
  assert.equal(s.freeShipCount, 3);
  assert.deepEqual(s.shops, [{ name: "A", count: 2 }]);
  assert.equal(summarize([]).median, 0);
});

function context(extra = {}) {
  return { site: config.site, siteUrl: "https://example.pages.dev", lists: config.lists, now: new Date("2026-12-24T21:05:00Z"), sample: false, verification: "", ...extra };
}

test("ランキングのページ: 広告表記・リンクの属性・エスケープ・構造化データ", () => {
  const list = config.lists.find((l) => l.slug === "kaden");
  const items = normalizeItems(rankingFixture);
  const html = renderListPage(context(), list, items);

  assert.ok(html.includes('<p class="pr-note">'), "広告表記がある");
  assert.ok(html.includes("Supported by Rakuten Developers"), "楽天ウェブサービスのクレジットがある");
  assert.ok(html.includes('<link rel="canonical" href="https://example.pages.dev/kaden/">'));
  assert.ok(html.includes("<h1>家電の売れ筋ランキング TOP30</h1>"));
  assert.ok(html.includes("【12月25日更新】"));
  assert.ok(!html.includes('name="robots"'), "本番のページは noindex にしない");

  // 商品名に入っていたタグは文字として表示され、実行されない
  assert.ok(!html.includes("<script>alert(1)"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));

  // 楽天の商品へ向かうリンクは、すべて広告リンクとして印を付ける
  const outbound = html.match(/<a [^>]*href="https:\/\/hb\.afl\.rakuten\.co\.jp[^>]*>/g) || [];
  assert.equal(outbound.length, 30 * 3);   // 画像・商品名・ボタン
  for (const tag of outbound) assert.ok(tag.includes('rel="sponsored nofollow noopener"'), tag);

  // 構造化データは JSON として読め、評価（レビュー）を自サイトのものとして載せていない
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  const itemList = blocks.find((b) => b["@type"] === "ItemList");
  assert.equal(itemList.numberOfItems, 30);
  assert.equal(itemList.itemListElement[0].url, "https://example.pages.dev/kaden/#rank-1");
  assert.ok(!JSON.stringify(blocks).includes("aggregateRating"));
  assert.ok(blocks.some((b) => b["@type"] === "BreadcrumbList"));

  // 自分自身へのリンクは「ほかのランキング」に出さない
  assert.ok(!html.includes('<li><a href="/kaden/">'));
  assert.ok(html.includes('<li><a href="/food/">'));
});

test("検索型のリストは「売れ筋」と書かない", () => {
  const list = config.lists.find((l) => l.slug === "handagote");
  const html = renderListPage(context(), list, normalizeItems(rankingFixture));
  assert.ok(html.includes("<h1>はんだごて：レビューが多い順 TOP30</h1>"));
  assert.ok(html.includes("売上の順位ではありません"));
  assert.ok(!html.includes("はんだごての売れ筋ランキング"));
});

test("トップページとサイトマップ", () => {
  const entries = config.lists.slice(0, 3).map((list) => ({ list, items: normalizeItems(rankingFixture) }));
  const home = renderHome(context({ verification: "abc123" }), entries);
  assert.ok(home.includes('<meta name="google-site-verification" content="abc123">'));
  assert.ok(home.includes('href="/sogo/"'));
  const map = renderSitemap(context(), ["/", "/sogo/"]);
  assert.ok(map.includes("<loc>https://example.pages.dev/sogo/</loc><lastmod>2026-12-25</lastmod>"));
});

// ---- 設定とビルド全体 ----

test("設定ファイルに問題がない", () => {
  validateConfig(config);
  for (const list of config.lists) {
    assert.ok(list.lead && list.lead.length > 20, `${list.slug}: 導入文がある`);
    assert.equal(list.points.length, 3, `${list.slug}: 選び方が 3 つある`);
    if (list.type === "ranking" && list.slug !== "sogo") assert.ok(Number.isInteger(list.genreId), `${list.slug}: genreId がある`);
    if (list.type === "ranking") assert.ok(list.expect, `${list.slug}: expect がある`);
  }
  assert.throws(() => validateConfig({ site: { name: "x" }, lists: [{ slug: "A B", type: "ranking", name: "n" }] }), BuildError);
  assert.throws(() => validateConfig({ site: { name: "x" }, lists: [{ slug: "a", type: "search", name: "n" }] }), /keyword/);
  assert.throws(() => validateConfig({ site: { name: "x" }, lists: [{ slug: "a", type: "ranking", name: "n" }, { slug: "a", type: "ranking", name: "m" }] }), /重複/);
});

test("SITE_URL の整形", () => {
  assert.equal(normalizeSiteUrl("https://example.pages.dev/"), "https://example.pages.dev");
  assert.equal(normalizeSiteUrl(" https://example.com/shop/ "), "https://example.com/shop");
  assert.throws(() => normalizeSiteUrl(""), BuildError);
  assert.throws(() => normalizeSiteUrl("http://example.com"), /https/);
});

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ranking-test-"));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

test("サンプル応答でサイト全体を作れる（検索エンジンには載らない設定になる）", async () => {
  await withTempDir(async (outDir) => {
    const result = await build({
      config, siteUrl: "http://localhost", outDir, staticDir: path.join(HERE, "..", "static"),
      fixturesDir: FIXTURES, now: new Date("2026-12-24T21:05:00Z"), log: () => {},
    });
    assert.equal(result.built.length, config.lists.length);
    assert.deepEqual(result.failures, []);
    for (const file of ["index.html", "sogo/index.html", "tester/index.html", "about/index.html", "404.html", "sitemap.xml", "robots.txt", "style.css", "favicon.svg", "_headers"]) {
      assert.ok(existsSync(path.join(outDir, file)), file);
    }
    const page = await readFile(path.join(outDir, "sogo", "index.html"), "utf8");
    assert.ok(page.includes('<meta name="robots" content="noindex">'));
    assert.ok(page.includes("サンプルデータ"));
    assert.equal(await readFile(path.join(outDir, "robots.txt"), "utf8"), "User-agent: *\nDisallow: /\n");
  });
});

test("本番の流れ: 失敗したリストだけ外して公開し、失敗が多ければ何も作らない", async () => {
  const small = { ...config, api: { intervalMs: 0 }, lists: config.lists.filter((l) => ["sogo", "kaden", "food", "handagote"].includes(l.slug)) };
  const seen = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    seen.push(u);
    const genre = u.searchParams.get("genreId");
    if (u.pathname.includes("/Search/")) return response(200, { Items: rankingFixture.Items });
    if (genre === "100227") return response(200, { title: "【楽天市場】ランキング市場 【家電】", Items: rankingFixture.Items });   // 食品のはずが家電
    const name = genre === "562637" ? "家電" : "総合";
    return response(200, { title: `【楽天市場】ランキング市場 【${name}】`, Items: rankingFixture.Items });
  };
  await withTempDir(async (outDir) => {
    const result = await build({
      config: small, siteUrl: "https://example.pages.dev", cred: CRED, outDir, staticDir: null,
      now: new Date("2026-12-24T21:05:00Z"), fetchImpl, sleep: noSleep, log: () => {},
    });
    assert.deepEqual(result.built.map((b) => b.slug), ["sogo", "kaden", "handagote"]);
    assert.equal(result.failures.length, 1);
    assert.equal(result.failures[0].slug, "food");
    assert.ok(!existsSync(path.join(outDir, "food")));

    assert.equal(seen[0].searchParams.has("genreId"), false);              // 総合はジャンル指定なし
    const search = seen.find((u) => u.pathname.includes("/Search/"));
    assert.equal(search.searchParams.get("keyword"), "はんだごて");
    assert.equal(search.searchParams.get("sort"), "-reviewCount");

    const home = await readFile(path.join(outDir, "index.html"), "utf8");
    assert.ok(!home.includes('name="robots"'));
    assert.ok(!home.includes('href="/food/"'));
    const map = await readFile(path.join(outDir, "sitemap.xml"), "utf8");
    assert.ok(map.includes("https://example.pages.dev/kaden/") && !map.includes("/food/"));
    assert.equal(await readFile(path.join(outDir, "robots.txt"), "utf8"), "User-agent: *\nAllow: /\n\nSitemap: https://example.pages.dev/sitemap.xml\n");
  });

  await withTempDir(async (outDir) => {
    const failing = async () => response(403, { errors: { errorMessage: "REFERRER_MISSING" } });
    await assert.rejects(build({ config: small, siteUrl: "https://example.pages.dev", cred: CRED, outDir, staticDir: null, fetchImpl: failing, sleep: noSleep, log: () => {} }), BuildError);
    assert.ok(!existsSync(path.join(outDir, "index.html")));
  });

  await assert.rejects(build({ config: small, siteUrl: "https://example.pages.dev", cred: {}, outDir: os.tmpdir(), log: () => {} }), /RAKUTEN_APP_ID/);
});

// ---- 公開先の URL の確認 ----

test("公開先のドメインと RANKING_SITE_URL の食い違いを知らせる", () => {
  const project = { subdomain: "urezuji-daily.pages.dev", domains: ["urezuji-daily.pages.dev", "www.example.com"] };
  const first = describeProject(project, "");
  assert.equal(first.level, "notice");
  assert.ok(first.message.includes("https://urezuji-daily.pages.dev"));
  assert.equal(describeProject(project, "https://urezuji-daily.pages.dev").level, "ok");
  assert.equal(describeProject(project, "https://WWW.example.com/").level, "ok");
  const wrong = describeProject({ subdomain: "urezuji-daily-9x2.pages.dev" }, "https://urezuji-daily.pages.dev");
  assert.equal(wrong.level, "warning");
  assert.ok(wrong.message.includes("urezuji-daily-9x2.pages.dev"));
  assert.equal(describeProject(project, "not a url").level, "warning");
  assert.equal(describeProject({}, "https://x.pages.dev").level, "warning");
});
