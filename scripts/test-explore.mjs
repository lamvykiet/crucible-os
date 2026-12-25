import test from "node:test";
import assert from "node:assert/strict";
import {
  slice, startQuery, drill, undrill, monthFigures, transactionsOf, runningTotals, timeBuckets,
  acrossYears, chartMonths, cutOf, countOf, sumOf, weekdayOf, unevenness, DIMS,
} from "../src/lib/explore.ts";
import { toLedger } from "../src/lib/exploreLedger.ts";

let n = 0;
const tx = (date, type, supplier, totalAmount, categoryGroup, o = {}) => ({
  id: o.id ?? `t${n++}`, date: new Date(`${date}T00:00:00Z`), type, supplier, totalAmount, categoryGroup,
  subGroup: null, source: "manual", accountId: null, allocations: [], ...o,
});
const T = "2026-12-24";
const book = toLedger([
  tx("2025-11-10", "Expense", "Coopmart", 700, "Groceries"),
  tx("2025-12-20", "Expense", "Coopmart", 900, "Groceries"),
  tx("2025-12-28", "Expense", "Coopmart", 5000, "Groceries"),
  tx("2026-11-20", "Expense", "BÁCH HÓA XANH", 300, "Groceries"),
  tx("2026-11-21", "Expense", "Bách Hóa Xanh", 100, "Groceries"),
  tx("2026-11-22", "Expense", "Bách Hóa Xanh", 100, "Groceries"),
  tx("2026-11-30", "Expense", "Uniqlo", 9999, "Shopping"),
  tx("2026-12-01", "Income", "Công ty", 10000, "Main Income", { subGroup: "Salary" }),
  tx("2026-12-02", "Income", "Khách", 2000, "Main Income", { allocations: [{ amount: 2000, project: { name: "Máy ép" } }] }),
  tx("2026-12-05", "Expense", "Uniqlo", 1000, "Shopping", { id: "split", allocations: [{ amount: 300, project: { name: "Máy ép" } }, { amount: 200, project: { name: "Máy ép" } }] }),
  tx("2026-12-06", "Refund", "Uniqlo", 100, "Shopping"),
  tx("2026-12-15", "Transfer", "Vay nhà", 4000, "Debt & Installments", { source: "debt" }),
  tx("2026-12-16", "Transfer", "Chuyển ví", 7777, "Transfer Out"),
  tx("2026-12-17", "Adjustment", "x", 8888, "Other"),
]);
const q = (side, o = {}) => ({ ...startQuery(side), ...o });
const cut = (o) => slice(book, "out", q("out", o), "2026-12", T);

test("sổ rút gọn: bỏ chuyển khoản và điều chỉnh, giữ trả gốc, gộp cách viết tên", () => {
  assert.equal(book.filter((r) => r.who === "Bách Hóa Xanh").length, 3);
  assert.equal(book.some((r) => r.who === "Chuyển ví" || r.who === "x"), false);
  assert.equal(book.filter((r) => r.kind === "principal").length, 1);
});
test("giao dịch chia cho dự án: tổng không đổi, đếm một lần, gộp lại đúng một dòng", () => {
  const parts = book.filter((r) => r.id === "split");
  assert.deepEqual(parts.map((r) => [r.project, r.amount]), [["Máy ép", 500], ["", 500]]);
  assert.equal(countOf(parts), 1);
  const one = transactionsOf(parts);
  assert.equal(one.length, 1);
  assert.equal(one[0].amount, 1000);
  assert.equal(parts[0].amount, 500); // không sửa dòng gốc
});
test("tháng: còn lại = thu − chi tiêu − trả gốc; hoàn tiền trừ vào chi", () => {
  const f = monthFigures(book, "2026-12");
  assert.deepEqual([f.income, f.salary, f.business, f.spend, f.own, f.project, f.principal, f.left], [12000, 10000, 2000, 900, 400, 500, 4000, 7100]);
});
test("tháng đang chạy so cùng số ngày; tháng đã đóng so trọn tháng", () => {
  assert.equal(cutOf("2026-12", T), 24);
  assert.equal(cut().totalBefore, 500); // bỏ khoản 30/11
  assert.equal(slice(book, "out", q("out"), "2026-12", "2026-12-31").totalBefore, 10499);
  assert.equal(cut({ against: "year" }).totalBefore, 900); // bỏ khoản 28/12/2025
});
test("tổng các mục luôn bằng tổng kỳ, ở mọi chiều, khoảng và mốc", () => {
  for (const side of ["in", "out"]) for (const dim of DIMS[side]) for (const span of ["1", "3", "6", "y", "12"]) for (const against of ["prev", "year", "none"]) {
    const s = slice(book, side, q(side, { dim, span, against }), "2026-12", T);
    assert.equal(s.items.reduce((a, i) => a + i.sum, 0), s.total);
    assert.equal(s.items.reduce((a, i) => a + i.wasSum, 0), s.totalBefore);
    assert.equal(timeBuckets(s).length, side && s.months.length === 1 ? 24 : s.months.length);
    assert.equal(runningTotals(book, s).now.filter((v) => v !== null).at(-1), s.total);
  }
});
test("mốc nằm trước ngày bắt đầu ghi sổ thì không so", () => {
  assert.equal(cut({ span: "12" }).comparable, false);
  assert.equal(cut({ span: "12" }).totalBefore, 0);
  assert.equal(slice(book, "in", q("in"), "2026-12", T).comparable, false); // thu mới có từ 12/2026
  assert.equal(cut({ against: "none" }).comparable, false);
});
test("soi sâu: lọc đúng phần, bỏ lọc quay về chiều cũ, không lặp chiều đã lọc", () => {
  const a = drill("out", q("out"), "Shopping");
  assert.deepEqual(a.filters, [["group", "Shopping"]]);
  assert.equal(a.dim, "who");
  assert.equal(slice(book, "out", a, "2026-12", T).total, 400);
  const b = drill("out", a, "Uniqlo");
  assert.equal(b.dim, "sub");
  assert.deepEqual(undrill(b, 1), { ...a, dim: "who" });
  assert.equal(drill("in", q("in", { dim: "account" }), "").dim, "source");
});
test("đếm và trung bình theo giao dịch; Vì sao/Cộng dồn luôn tính bằng tiền", () => {
  assert.equal(cut({ measure: "count" }).items.reduce((s, i) => s + i.now, 0), 2); // khoản chia hiện ở hai nhóm
  assert.equal(cut({ measure: "count" }).count, 1);
  assert.equal(cut({ measure: "avg", dim: "who" }).items[0].now, 900);
  assert.equal(cut({ measure: "count", view: "why" }).measure, "sum");
});
test("cỡ khoản xếp theo cả giao dịch, không theo phần đã chia", () => {
  const big = toLedger([tx("2026-12-01", "Expense", "A", 6_000_000, "X", { allocations: [{ amount: 90_000, project: { name: "P" } }] })]);
  const s = slice(big, "out", q("out", { dim: "size" }), "2026-12", T);
  assert.deepEqual(s.items.map((i) => i.key), ["4"]);
});
test("trục 12 tháng: tới tháng này; tháng cũ hơn thì tới tháng đang xem", () => {
  assert.deepEqual([chartMonths("2026-05", T)[0], chartMonths("2026-05", T).at(-1)], ["2026-01", "2026-12"]);
  assert.equal(chartMonths("2025-03", T).at(-1), "2025-03");
});
test("nhiều năm: tổng từng năm, mùa vụ bỏ tháng đang chạy và tính cả tháng trống", () => {
  const y = acrossYears(book, "out", T);
  assert.deepEqual(y.years.map((v) => [v.year, v.amount]), [["2025", 6600], ["2026", 11399]]);
  assert.deepEqual(y.season[11], { month: 12, avg: 5900, years: 1 });
  assert.deepEqual(y.season[0], { month: 1, avg: 0, years: 1 });
  assert.equal(y.season[10].years, 2);
});
test("thứ trong tuần bắt đầu từ thứ Hai; độ đều", () => {
  assert.equal(weekdayOf("2026-12-21"), 0);
  assert.equal(weekdayOf("2026-12-27"), 6);
  assert.equal(unevenness([5, 5, 5]), 0);
  assert.equal(unevenness([]), 0);
  assert.equal(sumOf([]), 0);
});
