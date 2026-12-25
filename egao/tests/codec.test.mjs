// 手紙 ⇄ リンク の変換のテスト（実行: node --test egao/tests/）
import test from "node:test";
import assert from "node:assert/strict";
import { encodeLetter, decodeLetter, looksLikeLetter, LetterError, LIMITS } from "../js/codec.js";

const sample = {
  key: 2, theme: 3, to: "ゆうき", from: "はる",
  msg: "お誕生日おめでとう🎂\nこの一年も、たくさん笑ってね。",
  date: new Date(2026, 11, 24),
};

test("書いた手紙が、そのまま読める", () => {
  const got = decodeLetter(encodeLetter(sample));
  assert.equal(got.key, 2);
  assert.equal(got.theme, 3);
  assert.equal(got.to, "ゆうき");
  assert.equal(got.from, "はる");
  assert.equal(got.msg, sample.msg);
  assert.deepEqual([got.date.getFullYear(), got.date.getMonth(), got.date.getDate()], [2026, 11, 24]);
});

test("リンクに使える文字だけでできていて、英字で終わる", () => {
  const hash = encodeLetter(sample);
  assert.match(hash, /^L[A-Za-z0-9_-]+z$/);
  assert.ok(looksLikeLetter(hash));
});

test("日本語は 1 文字あたり Base64 で 3 文字未満におさまる（UTF-16 を選ぶ）", () => {
  const msg = "あ".repeat(300);
  const hash = encodeLetter({ ...sample, to: "", from: "", msg });
  assert.ok(hash.length < 300 * 3, "長さ " + hash.length);
  assert.equal(decodeLetter(hash).msg, msg);
});

test("英数字だけなら UTF-8 を選ぶので、さらに短い", () => {
  const msg = "Happy birthday! ".repeat(10).trim();
  const hash = encodeLetter({ ...sample, to: "", from: "", msg });
  assert.ok(hash.length < msg.length * 1.5, "長さ " + hash.length);
  assert.equal(decodeLetter(hash).msg, msg);
});

test("Base64 を戻しただけでは本文が読めない", () => {
  const hash = encodeLetter({ ...sample, msg: "HIMITSU NO MESSAGE" });
  const raw = Buffer.from(hash.slice(1, -1), "base64url").toString("latin1");
  assert.ok(!raw.includes("HIMITSU"));
});

test("途中で切れたリンクは broken になる", () => {
  const hash = encodeLetter(sample);
  for (const cut of [1, 2, 5, 20]) {
    assert.throws(() => decodeLetter(hash.slice(0, -cut)), e => e instanceof LetterError && e.code === "broken", "末尾を " + cut + " 文字削った場合");
  }
});

test("1 文字でも書き換わっていたら broken になる", () => {
  const hash = encodeLetter(sample);
  for (let i = 3; i < hash.length - 1; i += 7) {
    const swapped = hash.slice(0, i) + (hash[i] === "A" ? "B" : "A") + hash.slice(i + 1);
    assert.throws(() => decodeLetter(swapped), e => e instanceof LetterError && e.code === "broken", i + " 文字目");
  }
});

test("手紙でない文字列は format になる", () => {
  for (const s of ["", "write", "demo", "Lshort", "L日本語のテキストが入ったリンクz"]) {
    assert.throws(() => decodeLetter(s), e => e instanceof LetterError && e.code === "format", JSON.stringify(s));
  }
});

test("未来のバージョンの手紙は version になる（古い画面で開いたとき、更新を案内できる）", () => {
  const bytes = Buffer.from(encodeLetter(sample).slice(1, -1), "base64url");
  bytes[0] = 9;
  assert.throws(() => decodeLetter("L" + bytes.toString("base64url") + "z"), e => e.code === "version");
});

test("長すぎる入力は上限で切り、制御文字は取り除く", () => {
  const got = decodeLetter(encodeLetter({
    key: 0, theme: 0,
    to: "な".repeat(50), from: "タブ\tと\u0000ヌル",
    msg: "😊".repeat(400) + "\u0007",
  }));
  assert.equal(Array.from(got.to).length, LIMITS.to);
  assert.equal(got.from, "タブ と ヌル");
  assert.equal(Array.from(got.msg).length, LIMITS.msg);   // 絵文字も 1 文字として数え、途中で割らない
  assert.ok(got.msg.endsWith("😊"));
});

test("本文の改行は残す。前後の空白は落とす", () => {
  const got = decodeLetter(encodeLetter({ ...sample, msg: "  1 行目\r\n2 行目\n\n4 行目  " }));
  assert.equal(got.msg, "1 行目\n2 行目\n\n4 行目");
});

test("本文が空の手紙は作れない", () => {
  assert.throws(() => encodeLetter({ ...sample, msg: "   \n " }), e => e.code === "empty");
});

test("宛名と差出人は空でもよい", () => {
  const got = decodeLetter(encodeLetter({ key: 0, theme: 0, to: "", from: "", msg: "やっほー" }));
  assert.equal(got.to, "");
  assert.equal(got.from, "");
  assert.equal(got.msg, "やっほー");
});
