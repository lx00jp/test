// HTML・文言・CSP・同梱ファイルが、たがいに食い違っていないかを確かめる
// （画面を動かさなくても見つけられる種類のまちがいを、ここで拾う）
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DICT } from "../js/i18n.js";
import { KEYS } from "../js/keys.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const app = read("js/app.js");
const css = read("style.css");

test("日本語と英語で、文言のキーがそろっている", () => {
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.ja).sort());
  for (const lang of ["ja", "en"]) for (const [key, value] of Object.entries(DICT[lang])) assert.ok(value.trim(), `${lang} ${key} が空`);
});

test("HTML に書いた文言のキーは、すべて辞書にある", () => {
  const keys = [...html.matchAll(/data-t(?:-ph|-aria)?="([^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 60);
  for (const key of keys) assert.ok(key in DICT.ja, `辞書にないキー: ${key}`);
});

test("HTML に下書きしてある日本語は、辞書の日本語と同じ", () => {
  for (const [, key, text] of html.matchAll(/data-t="([^"]+)"[^>]*>([^<]+)</g)) {
    assert.equal(text.trim(), DICT.ja[key], `下書きが古い: ${key}`);
  }
});

test("app.js が使う文言のキーは、すべて辞書にある", () => {
  // t("un." + hint) のように後ろへ足して作るキーは、下の「組み立てて作るキー」で確かめる
  const literal = [...app.matchAll(/\bt\("([a-zA-Z0-9.]+)"(?!\s*\+)/g), ...app.matchAll(/setT\([^,]+, "([a-zA-Z0-9.]+)"/g)].map(m => m[1]);
  assert.ok(literal.length > 40);
  // 条件で選んでいるキー（"a" : "b" の形）も拾う
  const picked = [...app.matchAll(/"((?:alt|let|env|rep|err)\.[a-zA-Z0-9]+)"/g)].map(m => m[1]);
  for (const key of [...literal, ...picked]) assert.ok(key in DICT.ja, `辞書にないキー: ${key}`);

  // 組み立てて作るキー
  for (const k of KEYS) {
    for (const part of ["name", "short", "how", "tip", "cond"]) assert.ok(`key.${k.id}.${part}` in DICT.ja, `key.${k.id}.${part}`);
    if (k.id !== "smile") assert.ok(`key.${k.id}.done` in DICT.ja, `key.${k.id}.done`);
  }
  for (const type of ["sun", "bloom", "eyes", "shy", "oneSide", "instant"]) {
    assert.ok(`type.${type}.name` in DICT.ja && `type.${type}.desc` in DICT.ja, type);
  }
  const themes = /const THEMES = \[([^\]]+)\]/.exec(app)[1].split(",").length;
  for (let i = 0; i < themes; i++) assert.ok(`theme.${i}` in DICT.ja, `theme.${i}`);
  const templates = /const TEMPLATES = \[([^\]]+)\]/.exec(app)[1].match(/[a-z]+/g);
  for (const id of templates) assert.ok(`tpl.${id}.label` in DICT.ja && `tpl.${id}.text` in DICT.ja, id);
  for (const hint of ["noFace", "closer", "needTwo"]) assert.ok(`un.${hint}` in DICT.ja, hint);
  for (const code of ["broken", "version"]) assert.ok(`err.${code}T` in DICT.ja && `err.${code}D` in DICT.ja, code);
});

test("例文は、文字数の上限におさまる", () => {
  for (const lang of ["ja", "en"]) {
    for (const [key, value] of Object.entries(DICT[lang])) {
      if (/^tpl\..+\.text$/.test(key) || key === "demo.msg") assert.ok(value.length <= 300, `${lang} ${key}`);
    }
  }
});

test("app.js が探す要素は、すべて HTML にある", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const wanted = [...app.matchAll(/\$\("([a-z0-9-]+)"\)/g)].map(m => m[1]);
  assert.ok(wanted.length > 100);
  for (const id of wanted) assert.ok(ids.has(id), `HTML にない id: ${id}`);
  // 配列やループで渡している id
  for (const id of ["home-write", "home-write2", "x-write", "w-to", "w-msg", "w-from"]) assert.ok(ids.has(id), id);
  const views = /const VIEWS = \[([^\]]+)\]/.exec(app)[1].match(/[a-z]+/g);
  for (const v of views) assert.ok(ids.has("v-" + v), "v-" + v);
  // id の重複がない
  const all = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(all.length, ids.size, "id が重複している");
});

test("ページに直接書いたスクリプトは、CSP の指紋と一致する", () => {
  for (const path of ["index.html", "l/index.html", "l/en/index.html"]) {
    const page = read(path);
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)[1];
    const inline = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.equal(inline.length, 1, path);
    const hash = createHash("sha256").update(inline[0], "utf8").digest("base64");
    assert.ok(csp.includes(`'sha256-${hash}'`), `${path}: CSP の sha256 を ${hash} に直す`);
    assert.ok(!/unsafe-inline|unsafe-eval'/.test(csp.replace("'wasm-unsafe-eval'", "")), `${path}: unsafe-* を許していない`);
  }
});

test("手紙のリンクの入口ページは、手紙（# 以降）を持ったまま本体へ移る", () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(read("l/index.html"))[1];
  for (const [from, to] of [
    ["/egao/l/", "/egao/"], ["/egao/l", "/egao/"], ["/egao/l/index.html", "/egao/"],
    ["/egao/l/en/", "/egao/"], ["/egao/l/en", "/egao/"], ["/l/", "/"], ["/mail/l/", "/mail/"],
  ]) {
    let moved = "";
    const location = { pathname: from, search: "?openExternalBrowser=1", hash: "#Labcz", replace: url => { moved = url; } };
    new Function("location", script)(location);
    assert.equal(moved, to + "?openExternalBrowser=1#Labcz", from);
  }
  assert.equal(script, /<script>([\s\S]*?)<\/script>/.exec(read("l/en/index.html"))[1]);
});

test("同梱した AI のファイルは、face.js に書いた大きさ・SHA-256 と一致する", () => {
  const face = read("js/face.js");
  const model = readFileSync(new URL("../vendor/mediapipe/face_landmarker.task", import.meta.url));
  const block = /model: \{[\s\S]*?bytes: (\d+),\s*sha256: "([0-9a-f]{64})"/.exec(face);
  assert.equal(model.length, Number(block[1]));
  assert.equal(createHash("sha256").update(model).digest("hex"), block[2]);
  // CSP で許している置き場所と、face.js が取りに行く場所が同じ版を指している
  const version = /const MP_VERSION = "([^"]+)"/.exec(face)[1];
  assert.ok(html.includes(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/`));
  assert.ok(html.includes(`https://unpkg.com/@mediapipe/tasks-vision@${version}/`));
});

test("長押しの長さは、JavaScript と CSS で同じ", () => {
  const ms = Number(/const HOLD_MS = (\d+)/.exec(app)[1]);
  const sec = Number(/\.hold\.holding \.hold-fill \{[^}]*transition: width (\d+(?:\.\d+)?)s linear/.exec(css)[1]);
  assert.equal(ms, sec * 1000);
});

test("ページが指している画像は、すべて置いてある（共有カードは 1200×630）", () => {
  const pages = [html, read("l/index.html"), read("l/en/index.html")];
  const names = new Set(pages.flatMap(page => [...page.matchAll(/["/]img\/([\w.-]+\.(?:png|svg))"/g)].map(m => m[1])));
  assert.deepEqual([...names].sort(), ["apple-touch-icon.png", "icon.svg", "og-letter-en.png", "og-letter.png", "og.png"]);
  for (const name of names) {
    const file = readFileSync(new URL("../img/" + name, import.meta.url));
    if (name.endsWith(".svg")) {
      assert.match(file.toString("utf8"), /^<svg /);
      continue;
    }
    // PNG は、先頭 8 バイトの印のあと、IHDR に幅と高さが 4 バイトずつ入っている
    assert.equal(file.subarray(1, 4).toString("latin1"), "PNG", name);
    const size = [file.readUInt32BE(16), file.readUInt32BE(20)];
    assert.deepEqual(size, name.startsWith("og") ? [1200, 630] : [180, 180], name);
  }
});
