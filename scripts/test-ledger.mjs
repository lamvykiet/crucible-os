import test from "node:test";
import assert from "node:assert/strict";
import { patchMoneyParts } from "../src/lib/transactionPatch.ts";
import { ledgerTotals, groupByDay } from "../src/lib/ledgerTotals.ts";
import { addDays, mondayOf, stepDay, dmy } from "../src/lib/dayNav.ts";

const ocr = { source: "ocr", subtotal: 500000, tax: 40000, serviceCharge: 10000, discount: 20000, totalAmount: 530000 };

test("sửa giao dịch: khoá không gửi thì giữ nguồn, thuế, phí, giảm giá", () => {
  assert.deepEqual(patchMoneyParts(ocr, { notes: "x" }, 530000), ocr);
  assert.equal(patchMoneyParts({ ...ocr, source: "debt" }, {}, 530000).source, "debt");
});
test("sửa giao dịch: đổi tổng thì bốn phần vẫn cộng ra đúng tổng", () => {
  const r = patchMoneyParts(ocr, {}, 600000);
  assert.equal(r.subtotal + r.tax + r.serviceCharge - r.discount, 600000);
});
test("sửa giao dịch: gửi 0 là đặt về 0, khác với không gửi", () => {
  assert.equal(patchMoneyParts(ocr, { tax: 0 }, 530000).tax, 0);
});
test("cộng sổ: hoàn tiền trừ vào chi, trả gốc và chuyển khoản tách riêng", () => {
  const t = ledgerTotals([
    { type: "Expense", amount: 690 }, { type: "Refund", amount: 200 }, { type: "Income", amount: 1000 },
    { type: "Transfer", amount: 50, source: "debt" }, { type: "Transfer", amount: 7, source: "manual" },
    { type: "Adjustment", amount: 9 },
  ]);
  assert.deepEqual(t, { count: 6, spent: 490, income: 1000, principal: 50, transfer: 7 });
});
test("gom theo ngày: ngày mới trước, tổng từng ngày đúng", () => {
  const rows = [["2026-12-23", 5], ["2026-12-24", 3], ["2026-12-23", 2]].map(([date, amount]) => ({ date, amount, type: "Expense" }));
  assert.deepEqual(groupByDay(rows).map((d) => [d.date, d.totals.spent]), [["2026-12-24", 3], ["2026-12-23", 7]]);
});
test("lùi ngày, tuần: qua tháng, qua năm, Chủ nhật thuộc tuần trước, không vượt hôm nay", () => {
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(mondayOf("2026-12-27"), "2026-12-21");
  assert.equal(mondayOf("2026-12-21"), "2026-12-21");
  assert.equal(stepDay("2026-12-24", 1, "2026-12-24"), "2026-12-24");
  assert.equal(stepDay("2026-12-20", 7, "2026-12-24"), "2026-12-24");
  assert.equal(dmy("2026-12-07"), "07/12/2026");
});
