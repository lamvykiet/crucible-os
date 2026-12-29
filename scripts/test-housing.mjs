// Kiểm tra cách tách phiếu nhà ở (không đụng DB). Số liệu ở đây là số bịa cho test.
import test from "node:test";
import assert from "node:assert/strict";
import { byMonth, byYear, comparable, defaultMonth, firstBill, kindOf, lastStep, mainCause, missingIn, toBills } from "../src/lib/housing.ts";

const line = (productName, totalPrice, quantity = 1) => ({ productName, totalPrice, quantity });
const tx = (date, subGroup, totalAmount, items = [], over = {}) => ({ id: date + subGroup, date: new Date(`${date}T00:00:00Z`), type: "Expense", supplier: "X", subGroup, totalAmount, items, ...over });
const building = (date, { fee = 500, water = 90, car = 0 } = {}) =>
  tx(date, "Management Fee", fee + water + 100 + car, [line("Phí quản lý", fee, 50.5), line("Nước sinh hoạt", water, 9), line("Gửi xe máy", 100), ...(car ? [line("Gửi xe oto", car)] : [])]);
const power = (date, amount) => tx(date, "Electricity", amount, [line("Điện tiêu thụ tháng 1", amount)]);
const amounts = (b) => Object.fromEntries(b.parts.map((p) => [p.kind, p.amount]));

test("nhận khoản theo tên dòng, bất kể cách mã hoá dấu", () => {
  for (const n of ["Gửi xe oto", "Gửi xe oto".normalize("NFD"), "Gửi xe ô tô", "Phí đỗ ô tô"]) assert.equal(kindOf(n), "car", n);
  assert.equal(kindOf("Gửi xe máy"), "moto");
  assert.equal(kindOf("Nước sinh hoạt"), "water");
  assert.equal(kindOf("Điện tiêu thụ tháng 9 năm 2022 (hoá đơn số 1)"), "electricity");
  assert.equal(kindOf("Management Fee"), "management");
  for (const n of ["Bảo hiểm cháy nổ", "Nước rửa chén", "Sửa máy nước nóng", "Bảo dưỡng ô tô", "Internet", ""]) assert.equal(kindOf(n), null, n);
});

test("một phiếu chung cư tách đủ khoản và cộng lại đúng tổng", () => {
  const [b] = toBills([building("2026-06-08", { car: 900 })]);
  assert.deepEqual(amounts(b), { management: 500, water: 90, moto: 100, car: 900 });
  assert.equal(b.source, "building");
  assert.equal(b.parts.find((p) => p.kind === "water").qty, 9);
  assert.equal(b.parts.find((p) => p.kind === "moto").qty, null);
});

test("dòng hàng chưa thuế thì chia phần chênh, tổng vẫn bằng tiền đã trả", () => {
  const [e] = toBills([tx("2026-02-02", "Electricity", 540, [line("Điện tiêu thụ tháng 1", 500, 263)])]);
  assert.deepEqual(amounts(e), { electricity: 540 });
  const [m] = toBills([tx("2026-02-02", "Management Fee", 1001, [line("Phí quản lý", 300), line("Nước sinh hoạt", 300), line("Gửi xe máy", 300)])]);
  assert.equal(m.parts.reduce((s, p) => s + p.amount, 0), 1001);
});

test("không có dòng hàng thì theo nhóm phụ; hoàn tiền là số âm; gốc lãi mua nhà không tính", () => {
  const bills = toBills([tx("2026-01-02", "Water", 80), tx("2026-01-03", "Electricity", 50, [], { type: "Refund" }), tx("2026-01-04", "Mortgage Interest", 999), tx("2026-01-05", "Internet", 200)]);
  assert.deepEqual(bills.map(amounts), [{ water: 80 }, { electricity: -50 }, { other: 200 }]);
  assert.equal(bills[1].source, null);
});

const bills = toBills([power("2025-05-02", 700), building("2025-06-02"), power("2025-06-02", 900), building("2025-07-02"), building("2026-06-08", { fee: 700, car: 900 }), power("2026-06-02", 1100), power("2026-07-02", 950)]);
const months = byMonth(bills), first = firstBill(bills);

test("thiếu phiếu: chỉ từ khi có loại phiếu đó, và không báo sớm trong tháng đang chạy", () => {
  assert.deepEqual(missingIn("2025-05", months, first, "2026-12-27"), []);
  assert.deepEqual(missingIn("2025-07", months, first, "2026-12-27"), ["electricity"]);
  assert.deepEqual(missingIn("2026-07", months, first, "2026-12-27"), ["building"]);
  assert.deepEqual(missingIn("2026-12", months, first, "2026-12-05"), []);
  assert.deepEqual(missingIn("2026-12", months, first, "2026-12-27"), ["building", "electricity"]);
  assert.deepEqual(missingIn("2027-01", months, first, "2026-12-27"), []);
});

test("tháng mở sẵn là tháng đủ phiếu gần nhất", () => {
  assert.equal(defaultMonth("2026-12", months, first), "2026-06");
  assert.equal(defaultMonth("2025-05", months, first), "2025-05");
  assert.equal(defaultMonth("2020-01", months, first), null);
});

test("chỉ so tổng khi cùng loại phiếu, và chỉ ra khoản góp nhiều nhất", () => {
  assert.equal(comparable(months.get("2026-06"), months.get("2025-06")), true);
  assert.equal(comparable(months.get("2026-07"), months.get("2025-07")), false);
  assert.equal(comparable(months.get("2026-06"), undefined), false);
  assert.deepEqual(mainCause(months.get("2026-06"), months.get("2025-06")), { kind: "car", diff: 900 });
});

test("trung bình năm chia cho số tháng có phiếu của từng khoản", () => {
  const y = byYear(months).find((x) => x.key === "2025");
  assert.deepEqual(y.bills, { building: 2, electricity: 2 });
  assert.equal(y.amount.electricity, 800);
  assert.equal(y.amount.management, 500);
  assert.equal(y.total, 500 + 90 + 100 + 800);
});

test("đổi giá: cần ba phiếu trước và ba phiếu sau", () => {
  const at = (fees) => byMonth(toBills(fees.map((fee, i) => building(`2026-0${i + 1}-02`, { fee }))));
  assert.deepEqual(lastStep("management", at([500, 500, 500, 700, 700, 700]), "2026-12"), { month: "2026-04", from: 500, to: 700 });
  assert.equal(lastStep("management", at([500, 500, 500, 700, 700]), "2026-12"), null);
  assert.equal(lastStep("management", at([500, 500, 500]), "2026-12"), null);
  assert.equal(lastStep("management", at([500, 500, 500, 700, 700, 700]), "2026-05"), null);
});
