# lx00jp / portfolio

Web アプリと組み込み向け C 言語の制作物をまとめたポートフォリオです。
すべてフレームワーク・ライブラリなしで書いていて、ビルド不要でそのままブラウザで開けます。

## 作品

| フォルダ | 内容 | 見どころ |
|---|---|---|
| [`learn-c/`](learn-c/) | C言語 なるほど図解 | ビット操作・ポインタ・リングバッファを、短いコードと触って動く図で説明 |
| [`apps/todo/`](apps/todo/) | タスク管理 | データを 1 か所で持ち、変更 → 保存 → 再描画の流れを統一。XSS 対策に `textContent` |
| [`apps/kakeibo/`](apps/kakeibo/) | 家計簿 | 円グラフを Canvas で自作、CSV 書き出し（RFC 4180 のエスケープ）、金額は整数で計算 |
| [`apps/weather/`](apps/weather/) | 天気予報 | Open-Meteo API を 2 段階で呼ぶ。通信失敗・該当なし・候補が複数のときの処理 |
| [`c/ringbuffer/`](c/ringbuffer/) | リングバッファ（C99） | malloc なし、2 のべき乗マスクで折り返し、`size_t` のオーバーフローまでテスト |

## 動かし方

```sh
# Web（どれか 1 つ）
python -m http.server 8000      # → http://localhost:8000/

# C のテスト
make -C c/ringbuffer test
```

C のテストは push のたびに GitHub Actions（gcc / clang）で実行されます。

## 公開

GitHub Pages でリポジトリのルートをそのまま公開できます（Settings → Pages → Branch: `main` / `/ (root)`）。
