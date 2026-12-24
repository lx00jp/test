# lx00jp / portfolio

Web アプリと組み込み向け C 言語の制作物をまとめたポートフォリオです。
すべてフレームワーク・ライブラリなしで書いていて、ビルド不要でそのままブラウザで開けます。

**ダウンロード不要。ブラウザでそのまま開けます → https://test-one-iota-54.vercel.app/**

## 作品

| フォルダ | 内容 | 見どころ | 開く |
|---|---|---|---|
| [`story/`](story/) | 1バイトの旅（3D ストーリー） | 「A」がマイコンを通って LED を光らせるまでを 3D で。モデルは three.js のコードで組み立て、スクロール量だけで場面を決めるので上に戻れば巻き戻る | [デモ](https://test-one-iota-54.vercel.app/story/) |
| [`learn-c/`](learn-c/) | C言語 なるほど図解 | ビット操作・ポインタ・リングバッファを、短いコードと触って動く図で説明 | [デモ](https://test-one-iota-54.vercel.app/learn-c/) |
| [`apps/todo/`](apps/todo/) | タスク管理 | データを 1 か所で持ち、変更 → 保存 → 再描画の流れを統一。XSS 対策に `textContent` | [デモ](https://test-one-iota-54.vercel.app/apps/todo/) |
| [`apps/kakeibo/`](apps/kakeibo/) | 家計簿 | 円グラフを Canvas で自作、CSV 書き出し（RFC 4180 のエスケープ）、金額は整数で計算 | [デモ](https://test-one-iota-54.vercel.app/apps/kakeibo/) |
| [`apps/weather/`](apps/weather/) | 天気予報 | Open-Meteo API を 2 段階で呼ぶ。通信失敗・該当なし・候補が複数のときの処理 | [デモ](https://test-one-iota-54.vercel.app/apps/weather/) |
| [`c/ringbuffer/`](c/ringbuffer/) | リングバッファ（C99） | malloc なし、2 のべき乗マスクで折り返し、`size_t` のオーバーフローまでテスト | コードのみ |

## 売れ筋デイリー（別サイト）

[`ranking/`](ranking/) は、楽天市場の売れ筋を公式 API で毎日取り込み、ランキングページを自動生成して Cloudflare Pages に公開する仕組みです（GitHub Actions で毎日実行）。
このポートフォリオとは別のサイトとして公開します。公開までの手順は [`ranking/README.md`](ranking/README.md) にあります。

## 手元で動かす場合

```sh
# Web（どれか 1 つ）
python -m http.server 8000      # → http://localhost:8000/

# C のテスト
make -C c/ringbuffer test
```

C のテストは push のたびに GitHub Actions（gcc / clang）で実行されます。

## 公開

Vercel で公開中（上の URL）。GitHub Pages でもリポジトリのルートをそのまま公開できます（Settings → Pages → Branch: `main` / `/ (root)`）。
