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

test("bộ luyện ngữ pháp: chia bộ kiểu VocaPy và chấm bốn dạng", async () => {
  const { setRanges, gradeItem } = await import("../src/lib/cjk/grammarSets.ts");
  const { cleanItem } = await import("../src/lib/cjk/grammarCompose.ts");
  assert.deepEqual(setRanges(20), [[0, 10], [10, 20]]);
  assert.deepEqual(setRanges(23), [[0, 10], [10, 23]]);
  assert.deepEqual(setRanges(25), [[0, 10], [10, 20], [20, 25]]);
  assert.deepEqual(setRanges(7), [[0, 7]]);
  assert.deepEqual(setRanges(0), []);

  const choice = cleanItem({ kind: "choice", prompt: "我____老师。", options: ["是", "在", "有"], answer: ["是"], explanation: "" });
  assert.ok(gradeItem(choice, "是") && !gradeItem(choice, "在"));
  assert.equal(cleanItem({ kind: "choice", prompt: "x", options: ["a", "b"], answer: ["c"] }), null);

  const order = cleanItem({ kind: "reorder", prompt: "Đây là sách của tôi.", pieces: ["这", "是", "我的", "书"], explanation: "" });
  assert.deepEqual(order.answer, ["这", "是", "我的", "书"]);
  assert.notDeepEqual(order.pieces, order.answer);
  assert.ok(gradeItem(order, ["这", "是", "我的", "书"]) && !gradeItem(order, ["是", "这", "我的", "书"]));

  const match = cleanItem({ kind: "match", prompt: "Nối", pairs: [{ left: "a", right: "1" }, { left: "b", right: "2" }, { left: "c", right: "3" }] });
  assert.ok(gradeItem(match, ["1", "2", "3"]) && !gradeItem(match, ["2", "1", "3"]));
  assert.equal(cleanItem({ kind: "match", prompt: "x", pairs: [{ left: "a", right: "1" }, { left: "b", right: "1" }, { left: "c", right: "3" }] }), null);

  const text = cleanItem({ kind: "text", prompt: "これ____本です。", answer: ["は"] });
  assert.ok(gradeItem(text, " は。") && !gradeItem(text, "が") && !gradeItem(text, ""));
});

test("chép chính tả: chữ Hán/kana so từng chữ, tiếng Hàn theo cụm", async () => {
  const { lineUnits, compareLine } = await import("../src/lib/dictation/types.ts");
  assert.deepEqual(lineUnits("我是学生。"), { units: ["我", "是", "学", "生"], char: true });
  assert.equal(lineUnits("ありがとう ございます").units.length, 10);
  assert.deepEqual(lineUnits("저는 학생입니다.").units, ["저는", "학생입니다"]);
  const r = compareLine("ありがとうございまず", "ありがとう ございます。");
  assert.equal(r.total, 10);
  assert.equal(r.correct, 9);
  assert.ok(compareLine("I am here", "I am here.").perfect);
});

test("bộ gõ pinyin: khớp trọn, gõ dở, gõ liền, sửa lỗi mờ, phồn thể", async () => {
  const { candidates } = await import("../src/lib/cjk/pinyinIme.ts");
  const cmn = JSON.parse(fs.readFileSync(new URL("../public/ime/pinyin-cmn.json", import.meta.url), "utf8"));
  const tw = JSON.parse(fs.readFileSync(new URL("../public/ime/pinyin-cmn-TW.json", import.meta.url), "utf8"));
  assert.equal(candidates(cmn, "wo")[0].text, "我");
  assert.equal(candidates(cmn, "xuesheng")[0].text, "学生");
  assert.ok(candidates(cmn, "xuesh").some((c) => c.text === "学生"));
  const ni = candidates(cmn, "nihao");
  assert.ok(ni.some((c) => c.text === "你" && c.consumed === 2));
  assert.ok(candidates(cmn, "zongguo").some((c) => c.text === "中国"));
  assert.equal(candidates(tw, "xuesheng")[0].text, "學生");
  assert.ok(candidates(cmn, "lv").some((c) => c.text === "绿"));
  assert.deepEqual(candidates(cmn, ""), []);
});
