import test from "node:test";
import assert from "node:assert/strict";
import { buildPeriods } from "../src/lib/periods.ts";
import { accountBalances } from "../src/lib/accounts.ts";
import { keepUserFields } from "../src/lib/debtTransactions.ts";
import { debtSummary } from "../src/lib/debtSchedule.ts";
import { clientToday } from "../src/lib/clientToday.ts";

const d = (s) => new Date(`${s}T00:00:00Z`);
const iso = (x) => x.toISOString().slice(0, 10);

test("kỳ đã trọn so với kỳ trước TRỌN (30/11 với hết 31/10)", () => {
  const p = buildPeriods("month", d("2026-11-30"));
  assert.equal(p.isComplete, true);
  assert.equal(iso(p.previous.to), "2026-11-01");
});
test("kỳ đang chạy vẫn cắt cùng số ngày", () => {
  const p = buildPeriods("month", d("2026-12-24"));
  assert.equal(iso(p.previous.to), "2026-11-25");
  assert.equal(iso(buildPeriods("month", d("2026-03-30")).previous.to), "2026-03-01"); // tháng 2 ngắn hơn
});

const acc = (o) => ({ id: "a", name: "A", kind: "bank", bank: null, last4: null, status: "active", notes: null,
  openingBalance: 1000, openingDate: d("2026-12-10"), creditLimit: null, statementDay: null, dueDay: null, ...o });
const tx = (date, type, totalAmount, o = {}) => ({ date: d(date), type, totalAmount, accountId: "a", toAccountId: null, ...o });
test("giao dịch trước ngày chốt số dư không được cộng lần hai", () => {
  const txs = [tx("2026-12-09", "Expense", 300), tx("2026-12-10", "Expense", 100), tx("2026-12-11", "Income", 50)];
  assert.equal(accountBalances([acc()], txs).accounts?.[0]?.balance ?? accountBalances([acc()], txs).rows?.[0]?.balance, 950);
  const none = accountBalances([acc({ openingDate: null })], txs);
  assert.equal((none.accounts ?? none.rows)[0].balance, 650);
});

const row = { id: "x", date: d("2026-12-01"), supplier: "Vay", type: "Expense", categoryGroup: "g", subGroup: "s",
  totalAmount: 5, paymentMethod: "bank_transfer", source: "debt", notes: "Kỳ 3/240 — lãi 9% × 31 ngày", userId: "u" };
test("lưu lại kỳ đã trả: giữ tài khoản và ghi chú tay, thay ghi chú máy sinh", () => {
  const old = { accountId: "timo", toAccountId: null, paymentMethod: "card", notes: "Kỳ 3/240 — lãi 8% × 31 ngày", categoryGroup: "Vay nợ", subGroup: null };
  const r = keepUserFields(row, old);
  assert.equal(r.accountId, "timo");
  assert.equal(r.paymentMethod, "card");
  assert.equal(r.notes, row.notes);
  // Nhóm đã đổi tên hoặc người dùng tự xếp lại thì không quay về tên viết cứng.
  assert.equal(r.categoryGroup, "Vay nợ");
  assert.equal(r.subGroup, "");
  assert.equal(keepUserFields(row, { ...old, notes: "trả sớm" }).notes, "trả sớm");
  assert.deepEqual(keepUserFields(row, undefined), row);
});
test("tóm tắt khoản nợ theo lịch", () => {
  const s = (o) => ({ openingBalance: 100, closingBalance: 90, payment: 12, interestRate: 9, status: "projected", ...o });
  assert.deepEqual(debtSummary([s({ status: "paid" }), s({ closingBalance: 80, interestRate: 10 })], 1),
    { remaining: 90, monthlyPayment: 12, interestRate: 10, status: "active" });
  assert.deepEqual(debtSummary([s({ status: "paid", closingBalance: 0 })], 7),
    { remaining: 0, monthlyPayment: 0, interestRate: 7, status: "settled" });
});
test("hôm nay: nhận ngày của người dùng, bỏ ngày lệch quá một ngày hoặc sai", () => {
  const now = new Date("2026-12-23T18:30:00Z"); // 01:30 ngày 24 ở Việt Nam
  assert.equal(iso(clientToday("2026-12-24", now)), "2026-12-24");
  for (const bad of [null, "2026-12-30", "2026-13-01", "x"]) assert.equal(iso(clientToday(bad, now)), "2026-12-23");
});
test("kỳ kế tiếp là kỳ sau kỳ đã chốt cuối, không phải kỳ cũ quên đánh dấu", () => {
  const s = (period, status, payment) => ({ period, status, payment, openingBalance: 100, closingBalance: 100 - period, interestRate: 9 });
  assert.equal(debtSummary([s(1, "projected", 5), s(2, "paid", 7), s(3, "projected", 8)], 9).monthlyPayment, 8);
  // Chỉ còn mỗi kỳ cũ chưa trả: khoản nợ vẫn đang mở.
  const only = debtSummary([s(1, "projected", 5), s(2, "paid", 7)], 9);
  assert.equal(only.monthlyPayment, 5);
  assert.equal(only.status, "active");
});
test("khoản chi còn sót tài khoản đích không cộng tiền cho tài khoản đó", () => {
  const two = [acc({ openingDate: null }), acc({ id: "b", openingDate: null })];
  const run = (type) => { const r = accountBalances(two, [tx("2026-12-11", type, 100, { toAccountId: "b" })]); return (r.accounts ?? r.rows).map((x) => x.balance); };
  assert.deepEqual(run("Expense"), [900, 1000]);
  assert.deepEqual(run("Transfer"), [900, 1100]);
});
