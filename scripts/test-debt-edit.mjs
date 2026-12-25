// Kiểm tra luật sửa / tất toán khoản nợ (không đụng DB).
import test from "node:test";
import assert from "node:assert/strict";
import { dayOf, parseDebt, statusAfterSchedule } from "../src/lib/debtEdit.ts";
import { debtOutstandingAt } from "../src/lib/netWorth.ts";

const body = (over = {}) => ({ name: " Vay xe ", type: "Auto Loan", startDate: "2025-01-15", dueDate: "", principal: 900, remaining: 800, monthlyPayment: 8, interestRate: 8.5, ...over });
const d = (s) => new Date(`${s}T00:00:00Z`);

test("không có lịch: nhận đủ trường, bỏ trống dư nợ thì bằng gốc", () => {
  const r = parseDebt(body(), false);
  assert.equal(r.data.name, "Vay xe");
  assert.equal(r.data.remaining, 800);
  assert.equal(r.data.dueDate, null);
  assert.equal(parseDebt(body({ remaining: "" }), false).data.remaining, 900);
  assert.equal(parseDebt(body({ remaining: 0 }), false).data.remaining, 0);
});

test("có lịch: chỉ nhận tên và loại, số tiền gửi kèm bị bỏ qua", () => {
  assert.deepEqual(parseDebt(body({ principal: 1, remaining: 1 }), true).data, { name: "Vay xe", type: "Auto Loan" });
});

test("dữ liệu sai thì báo lỗi, không tự sửa", () => {
  for (const bad of [{ name: "  " }, { principal: 0 }, { principal: "abc" }, { remaining: 901 }, { remaining: -1 }, { monthlyPayment: -5 },
    { interestRate: 101 }, { interestRate: "x" }, { startDate: "15/01/2025" }, { startDate: "2025-02-31" }, { dueDate: "2024-01-01" }, { principal: 3e9, remaining: 1 }])
    assert.ok(parseDebt(body(bad), false).error, JSON.stringify(bad));
  assert.equal(dayOf("2026-02-31"), null);
});

test("sửa lịch không làm khoản đã tất toán sống lại, trừ khi bỏ chốt một kỳ", () => {
  assert.equal(statusAfterSchedule("settled", "active", false), "settled");
  assert.equal(statusAfterSchedule("settled", "active", true), "active");
  assert.equal(statusAfterSchedule("active", "settled", false), "settled");
});

test("tài sản ròng: tất toán thì hết nợ từ ngày đó, tháng trước vẫn còn nợ", () => {
  const loan = {
    id: "x", name: "Vay", startDate: d("2025-01-15"), principal: 900, remaining: 800, status: "settled", dueDate: d("2026-12-10"),
    schedule: [{ period: 1, dueDate: d("2025-02-15"), openingBalance: 900, closingBalance: 800, status: "paid" }],
  };
  assert.equal(debtOutstandingAt(loan, d("2026-11-30")).value, 800);
  assert.equal(debtOutstandingAt(loan, d("2026-12-31")).value, 0);
  assert.equal(debtOutstandingAt({ ...loan, status: "active" }, d("2026-12-31")).value, 800);
  assert.equal(debtOutstandingAt({ ...loan, schedule: [] }, d("2026-12-31")).value, 0);
});
