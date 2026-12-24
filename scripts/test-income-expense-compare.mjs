import test from "node:test";
import assert from "node:assert/strict";
import { sameDayCut, withinCut } from "../src/lib/periods.ts";
import { tailAmount } from "../src/lib/incomeTail.ts";

const d = (s) => new Date(`${s}T00:00:00Z`);

test("tháng đang chạy: cắt kỳ đối chiếu ở đúng ngày hôm nay", () => {
  assert.equal(sameDayCut("2026-12", d("2026-12-24")), 24);
  assert.equal(withinCut(d("2026-11-24"), 24), true);
  assert.equal(withinCut(d("2026-11-25"), 24), false);
});
test("tháng đã đóng, tháng khác, hoặc ngày cuối tháng: so trọn tháng", () => {
  assert.equal(sameDayCut("2026-11", d("2026-12-24")), null);
  assert.equal(sameDayCut("2026-11", d("2026-11-30")), null);
  assert.equal(sameDayCut("2028-02", d("2028-02-28")), 28); // năm nhuận còn ngày 29
  assert.equal(sameDayCut("2027-02", d("2027-02-28")), null);
  assert.equal(withinCut(d("2026-10-31"), null), true);
});
test("phần 'Nơi khác' là mọi nơi KHÔNG có màu riêng, bất kể thứ tự danh sách", () => {
  // Danh sách xếp theo mới nhất trước; bốn nơi có màu riêng chọn theo TỔNG TIỀN.
  const names = ["Khách", "Ngân hàng", "Cty mới", "Quán A", "Quán B", "Cty cũ"];
  const named = ["Khách", "Cty mới", "Quán A", "Cty cũ"];
  const paid = { "Khách": 9, "Ngân hàng": 1, "Cty mới": 32, "Quán A": 22, "Cty cũ": 0, "Quán B": 0 };
  const tail = tailAmount(names, named, (n) => paid[n]);
  assert.equal(tail, 1);
  const total = names.reduce((s, n) => s + paid[n], 0);
  assert.equal(named.reduce((s, n) => s + paid[n], 0) + tail, total);
});
