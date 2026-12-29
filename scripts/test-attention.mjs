import test from "node:test";
import assert from "node:assert/strict";
import { buildAttention } from "../src/lib/financeAttention.ts";

const vi = (_, v) => v;
const money = (n) => `${n / 1e6}tr`;
const base = {
  isCurrentMonth: true, month: "2026-12", due: [], over: [], debtRatio: null,
  drafts: 0, blankDays: [], missingSubGroup: 0,
};
const run = (x) => buildAttention({ ...base, ...x }, vi, money);

test("không có gì chờ thì danh sách rỗng, không bịa việc", () => {
  assert.deepEqual(run({}), []);
});
test("hạn trả: quá ngày đứng trước, ngoài 7 ngày thì không hiện", () => {
  const due = [
    { id: "a", card: false, name: "Vay A", date: "2026-12-30", days: 6, amount: 5e6 },
    { id: "b", card: true, name: "Thẻ B", date: "2026-12-20", days: -4, amount: 3e6 },
    { id: "c", card: false, name: "Vay C", date: "2027-01-10", days: 17, amount: 1e6 },
  ];
  const r = run({ due });
  assert.deepEqual(r.map((x) => x.key), ["due:c:b", "due:d:a"]);
  assert.equal(r[0].tone, "bad");
  assert.match(r[0].title, /đã qua ngày dự kiến 4 ngày/);
  assert.deepEqual(r.map((x) => x.go.tab), ["accounts", "debts"]);
});
test("vượt ngân sách: gộp một dòng, nêu nhóm vượt nhiều tiền nhất", () => {
  const r = run({ over: [
    { name: "Đi lại", spent: 2.1e6, budget: 2e6 },
    { name: "Mua sắm", spent: 11e6, budget: 2e6 },
    { name: "Ăn uống", spent: 1e6, budget: 4e6 },
  ] });
  assert.equal(r.length, 1);
  assert.equal(r[0].title, "Mua sắm vượt ngân sách 9tr");
  assert.match(r[0].detail, /1 nhóm khác cũng vượt/);
});
test("sắp hết ngân sách: báo trước khi vượt, nhóm còn ít tiền nhất đứng đầu, tháng cũ thì thôi", () => {
  const near = [{ name: "Đi lại", spent: 1.8e6, budget: 2e6 }, { name: "Ăn uống", spent: 3.9e6, budget: 4e6 }];
  const r = run({ near, daysLeft: 9 });
  assert.deepEqual(r.map((x) => [x.key, x.tone]), [["near", "warn"]]);
  assert.match(r[0].title, /^Ăn uống sắp hết ngân sách/);
  assert.match(r[0].detail, /tháng còn 9 ngày\. 1 nhóm khác cũng sắp hết/);
  assert.deepEqual(run({ near, daysLeft: 9, isCurrentMonth: false }), []);
});
test("xem tháng cũ: chỉ còn việc của chính tháng đó", () => {
  const r = run({
    isCurrentMonth: false, drafts: 3, blankDays: [1, 2], missingSubGroup: 5,
    due: [{ id: "a", card: false, name: "A", date: "2026-12-25", days: 1, amount: 1 }],
    over: [{ name: "X", spent: 2, budget: 1 }],
  });
  assert.deepEqual(r.map((x) => x.key), ["over"]);
});
test("ngày trống: nút mở đúng ngày trống gần nhất", () => {
  assert.deepEqual(run({ blankDays: [3, 9] })[0].go, { addOn: "2026-12-09" });
});
