// HTML を組み立てる部分。
// 外から来た文字列（商品名・ショップ名など）は、必ず esc() を通してから HTML に入れる。

const LINK_ATTRS = 'target="_blank" rel="sponsored nofollow noopener"';

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function yen(n) {
  return `${Math.round(n).toLocaleString("ja-JP")}円`;
}

/** 長い文字列を n 文字で切って … を付ける */
export function clip(text, n) {
  const chars = Array.from(String(text));
  return chars.length <= n ? chars.join("") : chars.slice(0, n).join("") + "…";
}

/** 日本時間での日付・時刻の各表記 */
export function jst(date) {
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const pad = (v) => String(v).padStart(2, "0");
  return {
    long: `${p.year}年${p.month}月${p.day}日 ${pad(p.hour)}:${pad(p.minute)}`,
    short: `${p.month}月${p.day}日`,
    isoDate: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    isoDateTime: `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:00+09:00`,
  };
}

/** リストの種類ごとの言い回し */
function wording(list, count) {
  if (list.type === "search") {
    return {
      h1: `${list.name}：レビューが多い順 TOP${count}`,
      title: `${list.name} レビューが多い順TOP${count}`,
      listHeading: `レビュー件数の多い順（1〜${count}番目）`,
      unit: "番目",
      basis: `楽天市場の商品検索（キーワード「${list.keyword}」）の結果を、レビュー件数の多い順に並べたものです。売上の順位ではありません。検索結果なので、関連する別の商品が混ざることがあります。`,
      describe: (date) => `楽天市場で「${list.keyword}」を検索し、レビュー件数の多い順に${count}商品をまとめました（${date}更新）。`,
    };
  }
  return {
    h1: `${list.name}の売れ筋ランキング TOP${count}`,
    title: `${list.name}の売れ筋ランキングTOP${count}`,
    listHeading: `ランキング（1位〜${count}位）`,
    unit: "位",
    basis: `楽天市場が公開しているランキング（ジャンル: ${list.name}）の順位を、そのまま掲載しています。順位は楽天市場での売上などをもとに楽天市場が集計したもので、当サイトが独自に評価・採点したものではありません。`,
    describe: (date) => `楽天市場「${list.name}」ジャンルの売れ筋ランキングTOP${count}（${date}更新）。`,
  };
}

// ---- 集計 ----

const BUCKETS = [
  { label: "1,000円未満", test: (p) => p < 1000 },
  { label: "1,000〜2,999円", test: (p) => p >= 1000 && p < 3000 },
  { label: "3,000〜9,999円", test: (p) => p >= 3000 && p < 10000 },
  { label: "10,000円以上", test: (p) => p >= 10000 },
];

/** 商品の配列から、価格帯やレビューの集計を作る */
export function summarize(items) {
  const prices = items.map((i) => i.price).filter((p) => p > 0).sort((a, b) => a - b);
  const mid = Math.floor(prices.length / 2);
  const median = prices.length === 0 ? 0 : prices.length % 2 ? prices[mid] : Math.round((prices[mid - 1] + prices[mid]) / 2);
  const reviewed = items.filter((i) => i.reviewCount > 0 && i.reviewAverage > 0);
  const avgReview = reviewed.length ? reviewed.reduce((s, i) => s + i.reviewAverage, 0) / reviewed.length : 0;
  const shippingKnown = items.filter((i) => i.freeShipping !== null);
  const shopCounts = new Map();
  for (const i of items) if (i.shop) shopCounts.set(i.shop, (shopCounts.get(i.shop) || 0) + 1);
  return {
    count: items.length,
    priced: prices.length,
    min: prices[0] || 0,
    max: prices[prices.length - 1] || 0,
    median,
    reviewedCount: reviewed.length,
    avgReview,
    highCount: reviewed.filter((i) => i.reviewAverage >= 4.5).length,
    freeShipCount: shippingKnown.length ? shippingKnown.filter((i) => i.freeShipping).length : null,
    buckets: BUCKETS.map((b) => ({ label: b.label, count: prices.filter(b.test).length })),
    shops: [...shopCounts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
  };
}

// ---- 共通のレイアウト ----

function jsonLdTag(data) {
  // </script> で途切れないよう < をエスケープする
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

function layout(ctx, { title, description, path, body, jsonLd = [], noindex = false }) {
  const { site, siteUrl, sample, verification } = ctx;
  const canonical = siteUrl + path;
  const robots = noindex || sample ? '<meta name="robots" content="noindex">\n' : "";
  const verify = verification ? `<meta name="google-site-verification" content="${esc(verification)}">\n` : "";
  const sampleBanner = sample
    ? '<p class="sample-note">これは表示確認用のサンプルデータです。実在の商品・価格ではありません。</p>\n'
    : "";
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${robots}${verify}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
${jsonLd.map(jsonLdTag).join("\n")}
</head>
<body>
<p class="pr-note"><b>PR</b> 当サイトはアフィリエイト広告（楽天アフィリエイト）を利用しています。</p>
${sampleBanner}<header class="site-header">
  <div class="wrap">
    <a class="logo" href="/">${esc(site.name)}</a>
    <nav aria-label="サイト内メニュー"><a href="/#lists">ランキング一覧</a><a href="/about/">このサイトについて</a></nav>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <p>当サイトは ${esc(site.operator)} が個人で運営しています。楽天グループ株式会社が運営するサイトではありません。</p>
    <p>掲載している価格・レビュー・順位は取得した時点のものです。最新の価格・在庫・送料は、リンク先の楽天市場の商品ページでご確認ください。</p>
    <p><a href="/about/">運営者情報・広告について</a></p>
    <p class="credit"><!-- Rakuten Web Services Attribution Snippet FROM HERE --><a href="https://webservice.rakuten.co.jp/" target="_blank" rel="noopener">Supported by Rakuten Developers</a><!-- Rakuten Web Services Attribution Snippet TO HERE --></p>
  </div>
</footer>
</body>
</html>
`;
}

// ---- ランキングのページ ----

function itemHtml(item, index, unit) {
  const href = esc(item.url);
  const eager = index < 3;
  const img = item.image
    ? `<img src="${esc(item.image)}" alt="${esc(clip(item.name, 60))}" width="300" height="300" loading="${eager ? "eager" : "lazy"}" decoding="async">`
    : '<span class="noimg">画像なし</span>';
  const tax = item.taxIncluded === null ? "" : ` <small>${item.taxIncluded ? "税込" : "税別"}</small>`;
  const ship = item.freeShipping ? ' <span class="tag">送料込み</span>' : "";
  const price = item.price > 0 ? `<p class="price"><b>${esc(Math.round(item.price).toLocaleString("ja-JP"))}</b>円${tax}${ship}</p>` : "";
  const review = item.reviewCount > 0 && item.reviewAverage > 0
    ? `<p class="review"><span class="star" aria-hidden="true">★</span> <b>${item.reviewAverage.toFixed(2)}</b> <small>（レビュー ${item.reviewCount.toLocaleString("ja-JP")}件）</small></p>`
    : '<p class="review none"><small>レビューはまだありません</small></p>';
  const shop = item.shop ? `<p class="shop">${esc(item.shop)}</p>` : "";
  return `<li class="item${item.rank <= 3 ? " top" : ""}" id="rank-${item.rank}">
  <a class="thumb" href="${href}" ${LINK_ATTRS}>${img}</a>
  <div class="item-body">
    <p class="rank"><b>${item.rank}</b>${esc(unit)}</p>
    <h3 class="item-name"><a href="${href}" ${LINK_ATTRS}>${esc(item.name)}</a></h3>
    ${price}
    ${review}
    ${shop}
    <p class="cta-row"><a class="cta" href="${href}" ${LINK_ATTRS}>楽天市場で見る</a></p>
  </div>
</li>`;
}

function statsHtml(s, unitLabel) {
  const rows = [];
  if (s.priced > 0) {
    rows.push(["価格の範囲", `${yen(s.min)} 〜 ${yen(s.max)}`]);
    rows.push(["価格の中央値", yen(s.median)]);
  }
  if (s.reviewedCount > 0) {
    rows.push(["レビュー評価の平均", `${s.avgReview.toFixed(2)}（レビューのある ${s.reviewedCount} 商品）`]);
    rows.push(["評価 4.5 以上", `${s.highCount} 商品`]);
  }
  if (s.freeShipCount !== null) rows.push(["送料込みの商品", `${s.freeShipCount} 商品`]);
  if (s.shops.length) rows.push(["複数入っているショップ", s.shops.map((x) => `${x.name}（${x.count}商品）`).join("、")]);
  const buckets = s.priced > 0
    ? `<table class="buckets"><caption>価格帯ごとの商品数</caption><tbody>${s.buckets.map((b) =>
        `<tr><th scope="row">${esc(b.label)}</th><td><span class="meter"><i style="width:${Math.round((b.count / s.priced) * 100)}%"></i></span></td><td class="n">${b.count}</td></tr>`).join("")}</tbody></table>`
    : "";
  return `<section class="stats" aria-labelledby="stats-h">
  <h2 id="stats-h">数字で見る ${esc(unitLabel)}</h2>
  <div class="stats-grid">
    <dl>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${buckets}
  </div>
</section>`;
}

/**
 * @param ctx  { site, siteUrl, lists（公開する全リスト）, now, sample, verification }
 * @param list 設定ファイルの 1 件
 * @param items 商品の配列（normalizeItems の結果）
 */
export function renderListPage(ctx, list, items) {
  const when = jst(ctx.now);
  const count = items.length;
  const w = wording(list, count);
  const path = `/${list.slug}/`;
  const stats = summarize(items);
  const top = items[0];
  const priceRange = stats.priced > 0 ? `価格帯は${yen(stats.min)}〜${yen(stats.max)}。` : "";
  const description = `${w.describe(when.short)}いちばん上は「${clip(top.name, 28)}」。${priceRange}選ぶときのポイントもあわせて紹介します。`;
  const title = `${w.title}【${when.short}更新】｜${ctx.site.name}`;

  const points = (list.points || []).map((p) => `<div class="point"><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>`).join("\n");
  const guide = points
    ? `<section class="guide" aria-labelledby="guide-h">
  <h2 id="guide-h">${esc(list.guideTitle || `${list.name}を選ぶときのポイント`)}</h2>
  <div class="points">
${points}
  </div>
</section>`
    : "";
  const others = ctx.lists.filter((l) => l.slug !== list.slug)
    .map((l) => `<li><a href="/${esc(l.slug)}/">${esc(l.label || l.name)}</a></li>`).join("");

  const body = `<nav class="breadcrumb" aria-label="パンくずリスト"><a href="/">ホーム</a><span aria-hidden="true">›</span><span>${esc(list.label || list.name)}</span></nav>
<article>
<header class="page-head">
  <h1>${esc(w.h1)}</h1>
  <p class="updated"><time datetime="${when.isoDateTime}">${when.long}</time> 取得・毎日更新</p>
  <p class="lead">${esc(list.lead || "")}</p>
</header>
<section aria-labelledby="list-h">
  <h2 id="list-h">${esc(w.listHeading)}</h2>
  <ol class="items">
${items.map((item, i) => itemHtml(item, i, w.unit)).join("\n")}
  </ol>
</section>
${statsHtml(stats, `今日の TOP${count}`)}
${guide}
<section class="basis" aria-labelledby="basis-h">
  <h2 id="basis-h">この一覧について</h2>
  <p>${esc(w.basis)}</p>
  <p>価格・レビュー・順位は ${when.long} に取得した内容です。セールや在庫の状況で変わるため、購入の前にリンク先の商品ページで最新の内容を確認してください。商品へのリンクはアフィリエイトリンクで、リンク経由で購入されると運営者に紹介料が入ることがあります。順位や掲載内容が紹介料によって変わることはありません。</p>
</section>
</article>
<nav class="others" aria-labelledby="others-h">
  <h2 id="others-h">ほかのランキング</h2>
  <ul class="chips">${others}</ul>
</nav>`;

  const canonical = ctx.siteUrl + path;
  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "ホーム", item: ctx.siteUrl + "/" },
        { "@type": "ListItem", position: 2, name: list.label || list.name, item: canonical },
      ],
    },
    {
      "@context": "https://schema.org", "@type": "ItemList", name: w.h1, numberOfItems: count,
      itemListOrder: "https://schema.org/ItemListOrderAscending",
      itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: clip(item.name, 80), url: `${canonical}#rank-${item.rank}` })),
    },
  ];
  return layout(ctx, { title, description, path, body, jsonLd });
}

// ---- トップページ ----

function listCard(entry) {
  const { list, items } = entry;
  const thumbs = items.slice(0, 3).map((i) => i.image
    ? `<img src="${esc(i.image)}" alt="" width="300" height="300" loading="lazy" decoding="async">`
    : '<span class="noimg"></span>').join("");
  return `<li class="list-card">
  <a href="/${esc(list.slug)}/">
    <h3>${esc(list.label || list.name)}</h3>
    <div class="thumbs" aria-hidden="true">${thumbs}</div>
    <p class="first"><span>いま1番目</span>${esc(clip(items[0].name, 44))}</p>
  </a>
</li>`;
}

/** @param entries [{ list, items }] 公開するリストと、その商品 */
export function renderHome(ctx, entries) {
  const when = jst(ctx.now);
  const ranking = entries.filter((e) => e.list.type !== "search");
  const search = entries.filter((e) => e.list.type === "search");
  const section = (id, heading, note, group) => group.length
    ? `<section aria-labelledby="${id}">
  <h2 id="${id}">${esc(heading)}</h2>
  <p class="section-note">${esc(note)}</p>
  <ul class="list-grid">
${group.map(listCard).join("\n")}
  </ul>
</section>`
    : "";
  const body = `<header class="page-head home">
  <h1>${esc(ctx.site.tagline)}</h1>
  <p class="lead">${esc(ctx.site.description)}</p>
  <p class="updated"><time datetime="${when.isoDateTime}">${when.long}</time> 取得・毎日更新</p>
</header>
<div id="lists">
${section("genre-h", "ジャンル別の売れ筋ランキング", "楽天市場が公開しているランキングの順位を、ジャンルごとに掲載しています。", ranking)}
${section("theme-h", "テーマ別（レビューが多い順）", "キーワードで検索した結果を、レビュー件数の多い順に並べています。売上の順位ではありません。", search)}
</div>
<section class="basis" aria-labelledby="how-h">
  <h2 id="how-h">このサイトの見方</h2>
  <p>順位・価格・レビューは、楽天ウェブサービスの公式 API から1日1回取得しています。各ページには、選ぶときに確認したい点と、掲載商品の価格帯・レビューの集計を載せています。くわしくは<a href="/about/">このサイトについて</a>をご覧ください。</p>
</section>`;
  const jsonLd = [{ "@context": "https://schema.org", "@type": "WebSite", name: ctx.site.name, url: ctx.siteUrl + "/", inLanguage: "ja" }];
  return layout(ctx, {
    title: `${ctx.site.name}｜${ctx.site.tagline}`,
    description: ctx.site.description,
    path: "/",
    body,
    jsonLd,
  });
}

// ---- このサイトについて ----

export function renderAbout(ctx) {
  const { site } = ctx;
  const contact = site.contactUrl
    ? `<a href="${esc(site.contactUrl)}" target="_blank" rel="noopener">${esc(site.contactLabel || site.contactUrl)}</a>`
    : esc(site.contactLabel || "");
  const body = `<nav class="breadcrumb" aria-label="パンくずリスト"><a href="/">ホーム</a><span aria-hidden="true">›</span><span>このサイトについて</span></nav>
<article class="prose">
<h1>このサイトについて</h1>
<h2>どんなサイトか</h2>
<p>${esc(site.name)}は、楽天市場でいま売れている商品を、ジャンルごとに1ページで見られるようにまとめたサイトです。順位にくわえて、選ぶときに確認したい点と、掲載商品の価格帯やレビューの集計を載せています。</p>
<h2>運営者</h2>
<p>${esc(site.operator)}（個人）が運営しています。楽天グループ株式会社が運営するサイトではありません。</p>
<h2>広告（アフィリエイト）について</h2>
<p>当サイトは楽天アフィリエイトに参加しています。商品へのリンクはアフィリエイトリンクで、リンクを経由して商品が購入されると、楽天グループ株式会社から運営者に紹介料が支払われることがあります。購入する方の支払額が増えることはありません。</p>
<p>掲載する順位は楽天市場の集計（または検索結果の並び順）をそのまま使っており、紹介料の有無や金額で順位・掲載内容を変えることはありません。</p>
<h2>データについて</h2>
<p>順位・商品名・価格・レビュー・画像は、楽天ウェブサービスの公式 API から1日1回取得しています。取得した日時は各ページの上部に表示しています。</p>
<p>価格・在庫・送料・ポイントは、取得後に変わることがあります。購入の前に、必ずリンク先の楽天市場の商品ページで最新の内容を確認してください。</p>
<h2>免責事項</h2>
<p>掲載内容の正確さには注意していますが、内容を保証するものではありません。商品の購入や利用は、ご自身の判断でお願いします。商品そのものや配送・返品については、購入先のショップにお問い合わせください。</p>
<h2>プライバシー</h2>
<p>当サイト自体は、お名前やメールアドレスなどの個人情報を集めていません。商品へのリンクを開くと楽天市場のページに移動し、そこでは楽天グループ株式会社のプライバシーポリシーが適用されます。</p>
<h2>お問い合わせ</h2>
<p>${contact}</p>
</article>`;
  return layout(ctx, {
    title: `このサイトについて｜${site.name}`,
    description: `${site.name}の運営者、アフィリエイト広告の扱い、ランキングデータの出どころについて説明します。`,
    path: "/about/",
    body,
  });
}

export function renderNotFound(ctx) {
  const body = `<article class="prose">
<h1>ページが見つかりません</h1>
<p>お探しのページは、移動または削除された可能性があります。</p>
<p><a href="/">ランキング一覧へ戻る</a></p>
</article>`;
  return layout(ctx, { title: `ページが見つかりません｜${ctx.site.name}`, description: "お探しのページは見つかりませんでした。", path: "/404.html", body, noindex: true });
}

// ---- 検索エンジン向けのファイル ----

/** @param paths 例: ["/", "/kaden/", "/about/"] */
export function renderSitemap(ctx, paths) {
  const lastmod = jst(ctx.now).isoDate;
  const urls = paths.map((p) => `  <url><loc>${esc(ctx.siteUrl + p)}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function renderRobots(ctx) {
  if (ctx.sample) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nAllow: /\n\nSitemap: ${ctx.siteUrl}/sitemap.xml\n`;
}
