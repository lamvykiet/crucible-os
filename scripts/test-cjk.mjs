// node --import ./scripts/register-ts.mjs --test scripts/test-cjk.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pinyinTones, plainLatin, numberedPinyin, toHiragana, hanChars } from "../src/lib/cjk/text.ts";

test("thanh điệu từ pinyin", () => {
  assert.equal(pinyinTones("nǐ hǎo"), "3-3");
  assert.equal(pinyinTones("bàba"), "4");
  assert.equal(pinyinTones("de"), "5");
  assert.equal(pinyinTones(""), null);
});

test("so pinyin/romaji gần đúng", () => {
  assert.equal(plainLatin("Nǐ hǎo"), "nihao");
  assert.equal(plainLatin("lǜ"), "lu");
  assert.equal(numberedPinyin("nǐ hǎo"), "ni3hao3");
  assert.equal(toHiragana("カタカナ"), "かたかな");
  assert.deepEqual(hanChars("学校で学ぶ"), ["学", "校", "ぶ"].filter((c) => /\p{Script=Han}/u.test(c)));
});

test("kho từ: mọi lộ trình trỏ đúng từ, bộ không rỗng, từ có nghĩa", () => {
  for (const code of ["cmn", "cmn-TW", "ja", "ko"]) {
    const d = JSON.parse(fs.readFileSync(new URL(`../src/lib/cjk/data/${code}.json`, import.meta.url)));
    assert.ok(d.words.length > 5000, code);
    for (const p of d.paths) {
      assert.ok(p.sets.length > 0, `${code} ${p.id}`);
      for (const s of p.sets) {
        assert.ok(s.length >= 10 || p.sets.length === 1, `${code} ${p.id} bộ quá nhỏ`);
        for (const i of s) assert.ok(d.words[i]?.w, `${code} ${p.id} chỉ số ${i}`);
      }
    }
    const ids = new Set(d.paths.map((p) => p.id));
    assert.equal(ids.size, d.paths.length, `${code} trùng id lộ trình`);
    assert.ok(d.words.filter((w) => w.vi || w.en).length / d.words.length > 0.95, `${code} thiếu nghĩa`);
  }
});
