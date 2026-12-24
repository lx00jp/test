#!/usr/bin/env node
// Cloudflare Pages のプロジェクトの URL を調べて、RANKING_SITE_URL と合っているかを知らせる。
// GitHub Actions から呼ぶ。合っていないと canonical やサイトマップの URL がずれ、
// 楽天 API の Referer の確認にも通らなくなるので、公開の前に気づけるようにしている。
// 調べられなかったときも失敗にはせず、注意として表示するだけ。

import { pathToFileURL } from "node:url";

/**
 * @param {{subdomain?: string, domains?: string[]}} project Cloudflare API が返すプロジェクト情報
 * @param {string} siteUrl RANKING_SITE_URL の値（未設定なら空文字）
 * @returns {{level: "ok"|"notice"|"warning", title: string, message: string}}
 */
export function describeProject(project, siteUrl) {
  const domains = [...new Set([project.subdomain, ...(project.domains || [])].filter(Boolean).map((d) => String(d).toLowerCase()))];
  if (domains.length === 0) {
    return { level: "warning", title: "サイトの URL を確認できません", message: "Cloudflare Pages のプロジェクト情報にドメインがありませんでした。" };
  }
  const primary = `https://${domains[0]}`;
  if (!siteUrl) {
    return {
      level: "notice",
      title: "サイトの URL が決まりました",
      message: `このプロジェクトの URL は ${primary} です。Variables の RANKING_SITE_URL にこの URL を、楽天ウェブサービスの「許可されたウェブサイト」にこのドメインを設定してください。`,
    };
  }
  let host;
  try {
    host = new URL(siteUrl).hostname.toLowerCase();
  } catch {
    return { level: "warning", title: "RANKING_SITE_URL を読めません", message: `RANKING_SITE_URL が URL の形になっていません。${primary} のように設定してください。` };
  }
  if (domains.includes(host)) {
    return { level: "ok", title: "サイトの URL", message: `RANKING_SITE_URL（${host}）は、このプロジェクトのドメインと一致しています。` };
  }
  return {
    level: "warning",
    title: "サイトの URL が一致しません",
    message: `RANKING_SITE_URL のドメイン（${host}）が、このプロジェクトのドメイン（${domains.join("、")}）にありません。RANKING_SITE_URL と、楽天ウェブサービスの「許可されたウェブサイト」を ${primary} に合わせてください。`,
  };
}

async function main() {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, CF_PAGES_PROJECT: project, SITE_URL: siteUrl = "" } = process.env;
  let result;
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/pages/projects/${encodeURIComponent(project)}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      const reason = (json.errors || []).map((e) => e.message).join(" / ") || `HTTP ${res.status}`;
      console.log(`::warning title=Cloudflare Pages のプロジェクトを確認できません::${reason}（API トークンの権限と Account ID、プロジェクト名を確認してください）`);
      return;
    }
    result = describeProject(json.result || {}, siteUrl);
  } catch (e) {
    console.log(`::warning title=Cloudflare Pages のプロジェクトを確認できません::${e.message}`);
    return;
  }
  if (result.level === "ok") console.log(result.message);
  else console.log(`::${result.level} title=${result.title}::${result.message}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
