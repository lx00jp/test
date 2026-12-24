// 楽天ウェブサービス（2026 年の新仕様）を呼び出して、表示用のデータに整える部分。
//
// 新仕様で変わった点
//   - ドメインが openapi.rakuten.co.jp になった（旧 app.rakuten.co.jp は廃止）
//   - applicationId に加えて accessKey が必須
//   - Referer / Origin ヘッダーが、アプリ登録時の「許可されたウェブサイト」と一致している必要がある
//
// accessKey は URL に入るので、エラーメッセージやログに URL をそのまま出さないこと（mask() を通す）。

export const DEFAULT_ENDPOINTS = {
  ranking: "https://openapi.rakuten.co.jp/ichibaranking/api/IchibaItem/Ranking/20220601",
  search: "https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701",
};

/** API 呼び出しの失敗。メッセージに秘密の値は入れない。 */
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** 文字列の中に秘密の値が出てきたら *** に置き換える */
export function mask(text, secrets) {
  let out = String(text);
  for (const s of secrets) {
    if (s && String(s).length >= 4) out = out.split(String(s)).join("***");
  }
  return out;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * API を 1 回呼ぶ。429（呼びすぎ）と 5xx は少し待ってやり直す。
 * @param {string} endpoint
 * @param {Record<string, string|number|undefined|null>} params API 固有のパラメータ
 * @param {{applicationId: string, accessKey: string, affiliateId?: string, referer: string}} cred
 */
export async function callApi(endpoint, params, cred, { fetchImpl = fetch, sleep = wait, retries = 3 } = {}) {
  const secrets = [cred.applicationId, cred.accessKey, cred.affiliateId];
  const url = new URL(endpoint);
  const query = {
    applicationId: cred.applicationId,
    accessKey: cred.accessKey,
    affiliateId: cred.affiliateId,
    format: "json",
    formatVersion: 2,
    ...params,
  };
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const headers = {
    Accept: "application/json",
    Referer: cred.referer,
    Origin: new URL(cred.referer).origin,
  };

  let lastError = new ApiError("API を呼び出せませんでした");
  for (let attempt = 1; attempt <= retries; attempt++) {
    let res;
    let text;
    try {
      res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(20000) });
      text = await res.text();
    } catch (e) {
      lastError = new ApiError(`通信に失敗しました: ${mask(e.message, secrets)}`);
      if (attempt < retries) await sleep(2000 * attempt);
      continue;
    }
    const excerpt = mask(text.replace(/\s+/g, " ").slice(0, 300), secrets);
    if (res.status === 429 || res.status >= 500) {
      lastError = new ApiError(`HTTP ${res.status}: ${excerpt}`, res.status);
      if (attempt < retries) await sleep(3000 * attempt);
      continue;
    }
    if (!res.ok) throw new ApiError(`HTTP ${res.status}: ${excerpt}`, res.status);
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError(`JSON として読めない応答でした: ${excerpt}`, res.status);
    }
  }
  throw lastError;
}

// ---- 応答を表示用の形に整える ----

function isRakutenUrl(value, hostSuffixes) {
  try {
    const u = new URL(String(value));
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const ok = hostSuffixes.some((s) => u.hostname === s || u.hostname.endsWith("." + s));
    if (!ok) return null;
    u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}

// リンク先は楽天のドメインだけを通す（応答が想定外でも、関係ないサイトへのリンクを出さないため）
const LINK_HOSTS = ["rakuten.co.jp"];
const IMAGE_HOSTS = ["rakuten.co.jp", "r10s.jp"];

function firstImage(list, size) {
  if (!Array.isArray(list)) return null;
  for (const entry of list) {
    const raw = typeof entry === "string" ? entry : entry && entry.imageUrl;
    const url = isRakutenUrl(raw, IMAGE_HOSTS);
    if (!url) continue;
    const u = new URL(url);
    if (u.searchParams.has("_ex")) u.searchParams.set("_ex", `${size}x${size}`);   // サムネイルの大きさを指定し直す
    return u.toString();
  }
  return null;
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * ランキング API / 商品検索 API の応答から、商品の配列を取り出す。
 * formatVersion=1（Items[].Item に入れ子）と 2（Items[] に直接）のどちらでも読める。
 */
export function normalizeItems(json, { imageSize = 300 } = {}) {
  const rows = (json && (json.Items || json.items)) || [];
  if (!Array.isArray(rows)) return [];
  const items = [];
  for (const row of rows) {
    const it = (row && (row.Item || row.item)) || row;
    if (!it || typeof it !== "object") continue;
    const name = String(it.itemName || "").replace(/\s+/g, " ").trim();
    const affiliateUrl = isRakutenUrl(it.affiliateUrl, LINK_HOSTS);
    const itemUrl = isRakutenUrl(it.itemUrl, LINK_HOSTS);
    const url = affiliateUrl || itemUrl;
    if (!name || !url) continue;
    items.push({
      rank: toNumber(it.rank) || items.length + 1,
      name,
      url,
      isAffiliate: Boolean(affiliateUrl),
      price: toNumber(it.itemPrice),
      taxIncluded: it.taxFlag === undefined ? null : toNumber(it.taxFlag) === 0,
      freeShipping: it.postageFlag === undefined ? null : toNumber(it.postageFlag) === 0,
      image: firstImage(it.mediumImageUrls, imageSize),
      shop: String(it.shopName || "").trim(),
      reviewCount: toNumber(it.reviewCount),
      reviewAverage: toNumber(it.reviewAverage),
      code: String(it.itemCode || ""),
    });
  }
  return items;
}

/** 応答に入っているエラー情報を、形式を問わず 1 行の文字列にする（なければ null） */
export function errorInBody(json) {
  if (!json || typeof json !== "object") return null;
  if (json.error || json.error_description) return [json.error, json.error_description].filter(Boolean).join(": ");
  if (json.errors) return typeof json.errors === "string" ? json.errors : JSON.stringify(json.errors).slice(0, 300);
  return null;
}

/**
 * 1 つのリスト（設定ファイルの lists の 1 件）ぶんの商品を取得する。
 * type: "ranking" … 楽天市場ランキング API（ジャンル別の売れ筋）
 * type: "search"  … 楽天市場商品検索 API（キーワード検索。既定はレビュー件数の多い順）
 */
export async function fetchList(list, cred, { endpoints = DEFAULT_ENDPOINTS, ...options } = {}) {
  let json;
  if (list.type === "search") {
    json = await callApi(endpoints.search, {
      keyword: list.keyword,
      genreId: list.genreId,
      hits: 30,
      sort: list.sort || "-reviewCount",
      ...list.params,
    }, cred, options);
  } else {
    json = await callApi(endpoints.ranking, { genreId: list.genreId, ...list.params }, cred, options);
  }
  const bodyError = errorInBody(json);
  if (bodyError) throw new ApiError(mask(bodyError, [cred.applicationId, cred.accessKey, cred.affiliateId]));
  return json;
}

/**
 * ランキング API の応答タイトル（例: 「【楽天市場】ランキング市場 【家電】」）が、
 * 設定したジャンル名と合っているかを確かめる。ジャンル ID の打ち間違いで、
 * 見出しと中身が食い違ったページを公開しないための確認。
 * @returns {string|null} 食い違っていればその説明、問題なければ null
 */
export function titleMismatch(list, json) {
  if (list.type === "search" || !list.expect) return null;
  const title = json && typeof json.title === "string" ? json.title : "";
  if (!title.includes("【")) return null;            // タイトルにジャンル名が入っていない形式なら確認できないので通す
  if (title.includes(list.expect)) return null;
  return `ジャンル ID ${list.genreId ?? "（指定なし）"} の応答は「${title}」で、想定の「${list.expect}」と一致しません`;
}
