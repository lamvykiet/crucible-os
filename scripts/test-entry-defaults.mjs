import test from "node:test";
import assert from "node:assert/strict";
import { topGroups, topSuppliers } from "../src/lib/entryDefaults.ts";
import { accountPreset, paymentMethodOfAccount } from "../src/lib/invoice.ts";

const s = (supplier, count, type, categoryGroup) => ({ supplier, count, defaultsByType: { [type]: { categoryGroup } } });
const list = [s("Phở", 9, "Expense", "Food"), s("Grab", 5, "Expense", "Transport"), s("Cũ", 20, "Expense", "Đã xoá"), s("Công ty", 6, "Income", "Salary"), s("Một lần", 1, "Expense", "Food")];

test("nhóm hay dùng lên trước, thiếu thì lấy tiếp theo thứ tự danh mục", () => {
  assert.deepEqual(topGroups(list, "Expense", ["Housing", "Transport", "Food", "Health"], 3), ["Food", "Transport", "Housing"]);
});
test("nhóm không còn trong danh mục thì không gợi ý", () => {
  assert.ok(!topGroups(list, "Expense", ["Food"], 4).includes("Đã xoá"));
});
test("nơi hay tới: đúng loại giao dịch, đã dùng hơn một lần", () => {
  assert.deepEqual(topSuppliers(list, "Expense").map((x) => x.supplier), ["Phở", "Grab", "Cũ"]);
  assert.deepEqual(topSuppliers(list, "Income").map((x) => x.supplier), ["Công ty"]);
});
test("cách trả suy theo loại tài khoản, không đoán khi chưa biết", () => {
  assert.equal(paymentMethodOfAccount("credit_card"), "card");
  assert.equal(paymentMethodOfAccount("bank"), "bank_transfer");
  assert.equal(paymentMethodOfAccount(undefined), "unknown");
});
test("tài khoản gợi ý không cãi lại hoá đơn và không đè lựa chọn có sẵn", () => {
  const card = { id: "c1", kind: "credit_card" };
  assert.deepEqual(accountPreset({ accountId: "", paymentMethod: "unknown" }, card), { accountId: "c1", paymentMethod: "card" });
  assert.deepEqual(accountPreset({ accountId: "", paymentMethod: "cash" }, card), {});
  assert.deepEqual(accountPreset({ accountId: "x", paymentMethod: "unknown" }, card), {});
  assert.deepEqual(accountPreset({ accountId: "" }, undefined), {});
});
