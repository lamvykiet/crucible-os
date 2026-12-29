// Kiểm tra phép tính của "Theo dõi từng nhóm chi" (không đụng DB). Số liệu ở đây là số bịa cho test.
import test from "node:test";
import assert from "node:assert/strict";
import { budgetGroups, suggestBudget, spendCount, tooThin, alike, bigBuys, blocksOf, byTrack, causeOf, FOOD, rankScopes, scopeOf, spending, topPlaces, topTracks, usualBefore } from "../src/lib/tracks.ts";

let n = 0;
const row = (date, group, amount, over = {}) => ({ id: `t${n++}`, date, kind: "expense", who: "Quán", amount, whole: Math.abs(amount), group, sub: "", account: "", project: "", ...over });
const bySub = (r) => r.sub;

test("đi chợ và ăn ngoài là một nhóm; phần dự án vẫn là dự án", () => {
  assert.equal(scopeOf(row("2026-01-01", "Groceries", 1)), FOOD);
  assert.equal(scopeOf(row("2026-01-01", "Food & Dining", 1)), FOOD);
  assert.equal(scopeOf(row("2026-01-01", "Housing", 1)), "Housing");
  assert.equal(scopeOf(row("2026-01-01", "Groceries", 1, { project: "Bán áo" })), "project:Bán áo");
});

test("gộp theo tháng và năm; hoàn tiền trừ tiền nhưng không tính là một lần; giao dịch chia phần là một lần", () => {
  const rows = [row("2026-01-02", "A", 100, { sub: "x", id: "1" }), row("2026-01-02", "A", 50, { sub: "y", id: "1" }), row("2026-01-05", "A", -30, { sub: "x", kind: "refund" }), row("2026-02-05", "A", 10, { sub: "x" }), row("2026-02-05", "A", 999, { kind: "principal" })];
  const m = byTrack(spending(rows), bySub);
  assert.deepEqual([m.get("2026-01").total, m.get("2026-01").count, m.get("2026-01").amount, m.get("2026-01").counts], [120, 1, { x: 70, y: 50 }, { x: 1, y: 1 }]);
  assert.deepEqual([byTrack(spending(rows), bySub, 4).get("2026").total, byTrack(spending(rows), bySub, 4).get("2026").count], [130, 2]);
});

test("khoản mua lớn: chỉ khoản một lần, vượt một tháng bình thường", () => {
  const months = ["01", "02", "03", "04", "05"];
  const base = months.map((m) => row(`2026-${m}-03`, "Food & Dining", 3e6));
  const fee = months.map((m) => row(`2026-${m}-04`, "Children", 6e6, { sub: "Tuition" }));
  const phone = row("2026-03-09", "Assets", 20e6, { sub: "Devices" }), small = row("2026-04-09", "Assets", 2e6, { sub: "Devices" });
  assert.deepEqual([...bigBuys([...base, ...fee, phone, small])], [phone.id]);
  assert.deepEqual([...bigBuys(base)], []);
});

test("Nhà ở, Ăn uống, Đi lại luôn đứng đầu; lãi vay cuối dù ghi đều nhất", () => {
  const debt = ["01", "02", "03"].map((m) => row(`2026-${m}-01`, "Debt & Installments", 100));
  const rows = [...debt, row("2026-01-01", "Travel", 9), row("2026-01-01", "Transportation", 1), row("2026-01-01", "Groceries", 1), row("2026-01-01", "Housing", 1)];
  assert.deepEqual(rankScopes(rows), ["Housing", FOOD, "Transportation", "Travel", "Debt & Installments"]);
});

test("nhóm ghi đều đứng trước, khoản nhiều tiền đứng trước, thừa thì gộp", () => {
  const rows = [row("2026-01-01", "Housing", 1), row("2026-02-01", "Housing", 1), row("2026-01-01", "Travel", 900), row("2026-01-01", "Pets", 5)];
  assert.deepEqual(rankScopes(rows), ["Housing", "Travel", "Pets"]);
  const subs = ["a", "b", "c", "d"].map((sub, i) => row("2026-01-01", "X", 10 * (i + 1), { sub }));
  assert.deepEqual(topTracks([...subs, row("2026-01-01", "X", -5, { sub: "e", kind: "refund" })], bySub, 2), { keep: ["d", "c"], rest: ["b", "a"] });
});

test("mức thường: tối đa sáu tháng có ghi, dưới ba tháng thì không nói", () => {
  const rows = ["01", "02", "04"].map((m, i) => row(`2026-${m}-01`, "X", 100 * (i + 1), { sub: "a" }));
  const m = byTrack(rows, bySub);
  assert.equal(usualBefore(m, "2026-04"), null);
  assert.deepEqual([usualBefore(m, "2026-05").total, usualBefore(m, "2026-05").count, Math.round(usualBefore(m, "2026-05").amount.a)], [200, 1, 200]);
});

test("chỉ so khi ghi sổ dày tương đương; chỉ ra khoản góp nhiều nhất", () => {
  assert.equal(alike(90, 20), false);
  assert.equal(alike(24, 13), true);
  assert.equal(alike(0, 0), false);
  assert.deepEqual(causeOf({ a: 10, b: 50 }, { a: 30, c: 5 }), { key: "b", diff: 50 });
  assert.equal(causeOf({ a: 10 }, { a: 10 }), null);
});

test("tháng trước ghi quá ít thì không ra phần trăm; đếm tới cùng ngày", () => {
  const rows = [row("2026-11-02", "A", 15), row("2026-11-30", "A", 15), row("2026-11-03", "A", -5, { kind: "refund" }), row("2026-12-01", "A", 9, { id: "s" }), row("2026-12-01", "A", 9, { id: "s" })];
  assert.deepEqual([spendCount(rows, "2026-11"), spendCount(rows, "2026-11", 29), spendCount(rows, "2026-12")], [2, 1, 1]);
  assert.deepEqual([tooThin(20, 1), tooThin(20, 10), tooThin(20, 9), tooThin(0, 0), tooThin(3, 20)], [true, false, true, false, false]);
});

test("ngân sách: Ăn uống là hai danh mục, dự án và nợ không đặt ở đây; gợi ý làm tròn lên", () => {
  assert.deepEqual([budgetGroups(FOOD), budgetGroups("Housing"), budgetGroups("project:X"), budgetGroups("Debt & Installments")], [["Food & Dining", "Groceries"], ["Housing"], [], []]);
  const m = byTrack(["01", "02", "03"].map((x) => row(`2026-${x}-01`, "X", 120_000)), bySub);
  assert.deepEqual([suggestBudget(m, "2026-04"), suggestBudget(m, "2026-03")], [150_000, null]);
});

test("nơi chi: cộng theo nơi, đếm theo giao dịch", () => {
  const rows = [row("2026-01-01", "X", 10, { who: "A" }), row("2026-01-02", "X", 10, { who: "A" }), row("2026-01-02", "X", 50, { who: "B" }), row("2026-01-02", "X", -9, { who: "C", kind: "refund" })];
  assert.deepEqual(topPlaces(rows), [{ who: "B", amount: 50, count: 1 }, { who: "A", amount: 20, count: 2 }]);
});

test("mảng màu: diện tích đúng tỷ lệ, không tràn, không chồng", () => {
  const v = [1100, 900, 780, 150, 100], W = 400, H = 330, sum = v.reduce((a, x) => a + x, 0);
  const b = blocksOf(v, W, H);
  assert.equal(b.length, v.length);
  b.forEach((r, i) => {
    assert.ok(Math.abs((r.w * r.h) / (W * H) - v[i] / sum) < 1e-9);
    assert.ok(r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= W + 1e-6 && r.y + r.h <= H + 1e-6);
    b.slice(i + 1).forEach((o) => assert.ok(Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x) < 1e-6 || Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y) < 1e-6));
  });
  assert.deepEqual(blocksOf([], W, H), []);
});
