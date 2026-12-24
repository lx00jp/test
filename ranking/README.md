# 売れ筋デイリー（アフィリエイト用のランキングサイト）

楽天市場の売れ筋を毎日取り込み、アフィリエイトリンク付きのランキングページを自動で作って公開する仕組みです。
外部ライブラリは使っておらず、Node.js 20 以上があれば動きます。

```
GitHub Actions（毎日 05:17）
   │  ① 楽天ウェブサービスの公式 API から、ジャンルごとの順位・価格・レビューを取得
   │  ② ranking/dist/ に HTML・サイトマップ・robots.txt を生成
   ▼
Cloudflare Pages に公開  →  https://<プロジェクト名>.pages.dev
```

- **スクレイピングではなく公式 API を使っています。** 楽天市場は自動取得（スクレイピング）を規約で禁じており、アフィリエイトの提携を止められるおそれがあります。公式 API なら同じ情報が取れ、アフィリエイトリンクも API が作ってくれます。
- **取得したデータはリポジトリに入れません。** API の規約に「取得した情報を不特定多数が共有できる場所に保存しない」という決まりがあり、このリポジトリは公開だからです。毎回 API から取り直して、できあがったページだけを公開します。
- **公開先は Cloudflare Pages です。** いまポートフォリオを置いている Vercel の無料プランは非商用限定で、アフィリエイトサイトは置けません（`.vercelignore` でこのフォルダは Vercel から外してあります）。

## 公開までにやること

登録するのは Cloudflare と楽天の 2 つで、どちらも無料です。
キーやトークンは、チャットやコードには書かず、GitHub の **Settings → Secrets and variables → Actions** にだけ入れてください。

### 1. 公開先（Cloudflare）を用意する

1. [Cloudflare](https://dash.cloudflare.com/sign-up) のアカウントを作る
2. API トークンを作る: 右上のアイコン → My Profile → API Tokens → Create Token → Custom token。権限は **Account / Cloudflare Pages / Edit** だけにする
3. Account ID を控える（ダッシュボードの URL `dash.cloudflare.com/` の直後にある英数字）
4. プロジェクト名を決める（半角の英小文字・数字・ハイフン。例: `urezuji-daily`）
5. GitHub に次の 3 つを登録する

   | 種類 | 名前 | 値 |
   |---|---|---|
   | Secret | `CLOUDFLARE_API_TOKEN` | 手順 2 のトークン |
   | Secret | `CLOUDFLARE_ACCOUNT_ID` | 手順 3 の Account ID |
   | Variable | `CF_PAGES_PROJECT` | 手順 4 のプロジェクト名 |

6. このブランチを `main` にマージする（毎日の自動実行と公開は、`main` にあるときだけ動きます）
7. Actions タブ → Ranking site → Run workflow。実行結果のページに **「サイトの URL が決まりました … https://〜.pages.dev」** と出ます。これがサイトの URL です
   （プロジェクト名がほかの人に使われていると、名前の後ろに文字が足された URL になります）

### 2. 楽天（データとアフィリエイト）を用意する

1. [楽天アフィリエイト](https://affiliate.rakuten.co.jp/) にログインして **アフィリエイト ID** を確認する（楽天会員なら使えます）
2. [楽天ウェブサービス](https://webservice.rakuten.co.jp/) でアプリを新規登録する。項目名は変わることがありますが、入れる内容は次のとおりです
   - アプリの種類: Web アプリケーション（Web application）
   - アプリの URL と「許可されたウェブサイト」: 1-7 でわかったサイトのドメイン（`〜.pages.dev`）
3. 発行された **Application ID** と **Access Key** を控える
4. GitHub に次の 4 つを登録する

   | 種類 | 名前 | 値 |
   |---|---|---|
   | Secret | `RAKUTEN_APP_ID` | Application ID |
   | Secret | `RAKUTEN_ACCESS_KEY` | Access Key |
   | Secret | `RAKUTEN_AFFILIATE_ID` | 楽天アフィリエイト ID |
   | Variable | `RANKING_SITE_URL` | 1-7 でわかった URL（`https://〜.pages.dev`） |

   `RAKUTEN_AFFILIATE_ID` を入れ忘れると、サイトは動きますがリンクが通常のリンクになり、紹介料が入りません。

> 2026 年に API の仕様が変わり、Access Key と「許可されたウェブサイト」の登録が必須になりました。それ以前に取った ID は使えません。

### 3. 公開する

1. Actions タブ → Ranking site → Run workflow
2. 実行結果のページに、リストごとの取得件数が出ます。「失敗」と出たリストは公開されません（下の「うまくいかないとき」を参照）
3. サイトの URL を開いて確認する。以後は毎日 05:17 ごろに自動で更新されます

### 4. 検索エンジンとアフィリエイトに登録する

1. [Google Search Console](https://search.google.com/search-console) にサイトの URL を追加する（「URL プレフィックス」を選ぶ）。確認方法は「HTML タグ」を選び、表示されたタグの `content="..."` の中身を Variable `GOOGLE_SITE_VERIFICATION` に入れて、もう一度 Run workflow してから「確認」を押す
2. Search Console の「サイトマップ」に `sitemap.xml` を送信する
3. 楽天アフィリエイトの管理画面で、サイト情報にこのサイトの URL を登録する

## ジャンルを増やす・文章を直す

[`site.config.json`](site.config.json) の `lists` を編集します。

```jsonc
{
  "slug": "kaden",            // URL になる（https://…/kaden/）
  "type": "ranking",          // ranking = ジャンル別の売れ筋 / search = キーワード検索（レビュー件数順）
  "name": "家電",
  "expect": "家電",            // API が返すジャンル名にこの文字が入っていなければ公開しない（ID の打ち間違い対策）
  "genreId": 562637,           // 楽天のランキングページの URL に入っている数字（ranking.rakuten.co.jp/daily/562637/）
  "lead": "ページ冒頭の説明文",
  "points": [ { "title": "選ぶときのポイント", "text": "説明" } ]
}
```

`lead` と `points` は、このサイトだけの文章です。検索エンジンは、ほかのサイトと同じ内容しかないページを評価しません。自分の知っていること・実際に使った感想を書き足すほど、検索に出やすくなります。

## 手元で確認する

```sh
node --test ranking/test/build.test.mjs                 # テスト
node ranking/build.mjs --fixtures ranking/test/fixtures  # サンプルデータでサイトを作る（API は呼ばない）
python3 -m http.server 8000 -d ranking/dist              # → http://localhost:8000/
```

サンプルデータで作ったページには「サンプルデータです」の帯が出て、検索エンジンに載らない設定（noindex）になります。

## うまくいかないとき

| 実行結果のメッセージ | 原因と対処 |
|---|---|
| `HTTP 403` / `REFERRER_MISSING` など | 楽天のアプリ登録の「許可されたウェブサイト」と、`RANKING_SITE_URL` のドメインが一致しているか確認する |
| `HTTP 400` / `accessKey` | `RAKUTEN_ACCESS_KEY` が未設定か、旧仕様の ID を使っている |
| `HTTP 404` | API のバージョンが変わった可能性があります。[API 一覧](https://webservice.rakuten.co.jp/documentation)で現在の URL を確認し、`site.config.json` の `api.endpoints`（`ranking` / `search`）で上書きできます |
| `ジャンル ID … と一致しません` | `genreId` が違います。楽天のランキングページの URL で正しい数字を確認する |
| `取得に成功したリストが … のため、サイトを作りませんでした` | 半分以上のリストが失敗したときは、前回公開した内容をそのまま残します |

## 検索で上位に出すために

技術面でできることは入れてあります: ページごとの title / description、canonical、構造化データ（パンくず・一覧）、サイトマップ、robots.txt、スマホ対応、JavaScript なしの軽いページ、毎日の更新。

ただし、検索順位を約束することはできません。「楽天 ランキング」のような大きな言葉は、楽天自身や大手の比較サイトが上位を占めています。現実的なのは次の進め方です。

- **狭いテーマで勝負する。** 「はんだごて」「Raspberry Pi」のように、自分がくわしい分野のリスト（`type: "search"`）を増やし、選び方を自分の言葉で書く
- **独自ドメインを取る。** `pages.dev` のままでも載りますが、長く続けるなら独自ドメイン（年 1,500〜2,000 円ほど）のほうが有利です。取得したら Cloudflare Pages に設定し、`RANKING_SITE_URL` と楽天の「許可されたウェブサイト」を新しいドメインに変えてください
- **時間がかかる前提でいる。** 新しいサイトが検索に出始めるまで、ふつう数週間から数か月かかります

## 守っていること

- すべてのページの先頭に、広告であることの表記（PR）を入れています。景品表示法のステルスマーケティング規制への対応なので、消さないでください
- 商品へのリンクには `rel="sponsored nofollow"` を付けています（Google が求める、広告リンクの印）
- 楽天のレビュー評価を、自分のサイトの評価のように見せる構造化データは出していません
- フッターに楽天ウェブサービスのクレジットと、運営者が楽天ではないことを表示しています
- 順位は API の並び順のままで、紹介料によって入れ替えていません
