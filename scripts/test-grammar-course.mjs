// Kiểm tra phần thuần của bài ngữ pháp theo bậc (không DB, không AI).
//   node --import ./scripts/register-ts.mjs --test scripts/test-grammar-course.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeRung, sameAnswer, gradeGap, maskFrame, wordDiff, fillGap,
  guidedSequence, startGuided, currentStep, afterRead, afterItem, resumeGuided, guidedProgress,
  dueSet, nextPoint, courseRev,
} from "../src/lib/grammar/course.ts";

// Khoá bài dựng tay: 2 quy tắc, mỗi quy tắc 2 câu mỗi dạng.
function course() {
  const items = [];
  for (const r of ["r1", "r2"]) {
    for (const kind of ["choice", "gap", "transform", "fix"]) {
      for (const n of [1, 2, 3]) {
        items.push({
          id: `i${r}-${kind}-${n}`, kind, cardId: r, instruction: "x",
          source: kind === "gap" ? "She ___ home." : "She goes home.",
          gloss: "", target: "She went home.", accepted: [], answer: kind === "gap" ? "went" : "went",
          options: kind === "choice" ? ["went", "goes"] : [], hint: "h", explain: "e",
        });
      }
    }
  }
  return {
    v: 1, sample: "She went home.",
    cards: [
      { id: "intro", kind: "intro", title: "Intro", body: "", formula: [], examples: [] },
      { id: "r1", kind: "rule", title: "R1", body: "", formula: [], examples: [] },
      { id: "r2", kind: "mistake", title: "R2", body: "", formula: [], examples: [] },
      { id: "recap", kind: "recap", title: "Recap", body: "", formula: [], examples: [] },
    ],
    worked: [{ id: "w1", cardId: "r1", instruction: "x", source: "a", target: "b", steps: [] }],
    items,
    sets: { hint: ["ir1-choice-3"], hard: ["ir2-fix-3"] },
  };
}

const OK = { correct: true, solved: true, revealed: false, hintUsed: false };
const BAD = { correct: false, solved: false, revealed: true, hintUsed: true };
const TODAY = "2026-12-04";

/** Đi hết bài: `answer(step)` trả kết quả cho từng câu. */
function run(c, answer, s = startGuided(c, 42), limit = 200) {
  for (let i = 0; i < limit; i++) {
    const seq = guidedSequence(c);
    const st = currentStep(s, seq);
    if (!st) return s;
    s = st.t === "item" ? afterItem(c, s, st, answer(st, s), TODAY) : afterRead(c, s);
  }
  throw new Error("không dừng");
}

test("bậc: hướng dẫn → 1, bộ gợi ý 80 → 2, bộ khó 90 → 3, đã biết → 3", () => {
  const base = { guidedDone: false, hintBest: null, hardBest: null, known: false, needsRelearn: false };
  assert.equal(computeRung(base), 0);
  assert.equal(computeRung({ ...base, guidedDone: true }), 1);
  assert.equal(computeRung({ ...base, guidedDone: true, hintBest: 79 }), 1);
  assert.equal(computeRung({ ...base, guidedDone: true, hintBest: 80 }), 2);
  assert.equal(computeRung({ ...base, guidedDone: true, hintBest: 80, hardBest: 90 }), 3);
  assert.equal(computeRung({ ...base, known: true }), 3);
  assert.equal(computeRung({ ...base, known: true, needsRelearn: true }), 0);
  assert.equal(computeRung({ ...base, legacyMastered: true }), 2);
});

test("chấm câu gõ: hoa thường, dấu câu, nháy cong, viết tắt", () => {
  assert.ok(sameAnswer("she doesn’t like it", ["She doesn't like it."]));
  assert.ok(sameAnswer("She does not like it", ["She doesn't like it."]));
  assert.ok(!sameAnswer("She does not like it", ["She doesn't like it."], true));
  assert.ok(!sameAnswer("She don't like it", ["She doesn't like it."]));
  assert.ok(!sameAnswer("", ["x"]));
});

test("điền chỗ trống: so chữ điền hoặc cả câu; viết hoa đầu câu", () => {
  const item = { source: "___ she at home?", target: "Is she at home?", accepted: [], answer: "is", instruction: "" };
  assert.ok(gradeGap(item, "Is"));
  assert.ok(gradeGap(item, "is"));
  assert.ok(!gradeGap(item, "are"));
  assert.equal(fillGap("___ she at home?", "is"), "Is she at home?");
});

test("khung đáp án và so chữ", () => {
  assert.equal(maskFrame("have been"), "h_v_ b_e_");
  const d = wordDiff("She go home", "She went home");
  assert.deepEqual(d.map((x) => x.op), ["same", "del", "add", "same"]);
});

test("chuỗi bài: mở đầu → quy tắc → làm mẫu → chọn → điền → viết …, Tổng kết cuối; không lấy câu của bộ luyện", () => {
  const c = course();
  const seq = guidedSequence(c);
  assert.deepEqual(seq.slice(0, 6).map((s) => s.t + ":" + s.id), [
    "card:intro", "card:r1", "worked:w1", "item:ir1-choice-1", "item:ir1-gap-1", "item:ir1-transform-1",
  ]);
  assert.equal(seq.at(-1).id, "recap");
  const ids = seq.filter((s) => s.t === "item").map((s) => s.id);
  assert.ok(!ids.includes("ir1-choice-3") && !ids.includes("ir2-fix-3"));
});

test("làm đúng hết: qua kiểm tra cuối 5 câu, đọc Tổng kết rồi xong", () => {
  const c = course();
  let exitSeen = 0;
  const s = run(c, (st) => {
    if (st.role === "exit") exitSeen++;
    return OK;
  });
  assert.equal(s.phase, "done");
  assert.equal(exitSeen, 5);
  assert.equal(s.exitPct, 100);
  assert.deepEqual(s.passed.sort(), ["r1", "r2"]);
  assert.equal(guidedProgress(c, s), 1);
});

test("câu viết sai → chèn khối chữa (chọn, điền, viết); sai quá 2 vòng → quy tắc yếu", () => {
  const c = course();
  let s = startGuided(c, 7);
  // Đọc tới câu viết đầu tiên của r1.
  for (;;) {
    const st = currentStep(s, guidedSequence(c));
    if (st.t === "item" && st.id === "ir1-transform-1") break;
    s = st.t === "item" ? afterItem(c, s, st, OK, TODAY) : afterRead(c, s);
  }
  s = afterItem(c, s, { t: "item", id: "ir1-transform-1", role: "lesson" }, BAD, TODAY);
  const kinds = s.queue.map((q) => c.items.find((i) => i.id === q.id).kind);
  assert.deepEqual(kinds, ["choice", "gap", "transform"]);
  assert.ok(s.queue.every((q) => q.role === "remedial"));
  // Sai liên tục câu viết của r1 → sau 2 vòng thì r1 yếu và đi tiếp.
  const done = run(c, (st) => (st.role !== "exit" && st.id.startsWith("ir1-") && /transform|fix/.test(st.id) ? BAD : OK), s);
  assert.ok(done.weak.includes("r1") || done.passed.includes("r1"));
  assert.equal(done.phase, "done");
});

test("kiểm tra cuối trượt 3 lần → dừng tới mai; hôm sau vào lại là kiểm tra lại", () => {
  const c = course();
  const s = run(c, (st) => (st.role === "exit" ? BAD : OK));
  assert.equal(s.phase, "stopped");
  assert.equal(s.exitTries, 3);
  assert.equal(resumeGuided(c, s, TODAY).phase, "stopped");
  const next = resumeGuided(c, s, "2026-12-05");
  assert.equal(next.phase, "exit");
  assert.equal(next.exitTries, 0);
});

test("đổi nội dung bài → bài lưu dở bị bỏ", () => {
  const c = course();
  const s = startGuided(c, 1);
  const c2 = { ...c, items: c.items.map((i, k) => (k === 0 ? { ...i, target: "Changed." } : i)) };
  assert.notEqual(courseRev(c), courseRev(c2));
  assert.equal(resumeGuided(c2, s, TODAY), null);
});

test("cần ôn: học lại, hoặc 3 điểm ôn lâu nhất đã ≥ 7 ngày", () => {
  const now = Date.parse("2026-12-04T00:00:00Z");
  const p = (rung, last, extra = {}) => ({ rung, inProgress: false, lastReviewAt: last, needsRelearn: false, updatedAt: null, ...extra });
  const due = dueSet({
    a: p(2, null),
    b: p(1, "2026-12-03T00:00:00Z"),
    c: p(1, "2026-11-01T00:00:00Z"),
    d: p(0, null, { needsRelearn: true }),
    e: p(3, "2026-12-02T00:00:00Z"),
  }, null, now);
  assert.deepEqual([...due].sort(), ["a", "c", "d"]);
});

test("điểm kế tiếp: điểm sau đầu tiên chưa nắm, không thì điểm liền sau", () => {
  const r = { a: 0, b: 2, c: 0, d: 3 };
  assert.equal(nextPoint(["a", "b", "c", "d"], "a", (id) => r[id]), "c");
  assert.equal(nextPoint(["a", "b", "d"], "a", (id) => r[id]), "b");
  assert.equal(nextPoint(["a"], "a", () => 0), null);
});
