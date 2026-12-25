# vendor — 外部ライブラリのコピー

えがお便が使っている外部のコードとモデルです。npm の配布物をそのままコピーしています。

| ファイル | 中身 | 版 | ライセンス |
|---|---|---|---|
| `mediapipe/vision_bundle.mjs` | MediaPipe Tasks Vision（JavaScript 部分） | 0.10.21 | Apache-2.0（`mediapipe/LICENSE`） |
| `mediapipe/vision_wasm_internal.js` | WASM を起動するローダー | 0.10.21 | Apache-2.0 |
| `mediapipe/vision_wasm_nosimd_internal.js` | 同上（SIMD 非対応の古い端末用） | 0.10.21 | Apache-2.0 |
| `mediapipe/face_landmarker.task` | 顔ランドマーク＋表情モデル（float16 / v1） | — | Apache-2.0 |
| `qrcode/qrcode.mjs` | QR Code Generator（Kazuhiko Arase） | 2.0.4 | MIT（ファイル先頭に記載） |

## なぜ CDN から import せず、コピーを置くのか

カメラを扱うページなので、**実行される JavaScript はすべて自分のサイトから配る**ことにしています。
CDN 側で中身が差し替わっても、このページのカメラ映像に触れるコードは変わりません。

大きなバイナリ 2 つ（WASM 約 9.6MB、モデル 約 3.7MB）だけは CDN から取りますが、
`js/face.js` に書いた SHA-256 と一致したものしか使いません。

## なぜ最新版ではなく 0.10.21 なのか

`@mediapipe/tasks-vision` は 1.0.0 以降、利用状況の計測データを Google に送るようになりました
（配布物の README「Privacy Notice」と、`odml.pa.googleapis.com/v1/log` への送信コードで確認）。
えがお便は「何も送信しない」ことを約束にしているので、送信コードが入っていない最後の系列のうち、
WASM がいちばん小さい 0.10.21 に固定しています。1.5.0 と出力を比べ、表情の値の差が最大 0.002 であることを確認済みです。

## 変更点

- `vision_bundle.mjs` の末尾にあった `//# sourceMappingURL=...` の 1 行だけ削除（存在しないファイルを取りに行かないように）。
- それ以外は無改変です。

## SHA-256

```
f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7  vision_wasm_internal.wasm（CDN から取得）
3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4  vision_wasm_nosimd_internal.wasm（CDN から取得）
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  face_landmarker.task
```
