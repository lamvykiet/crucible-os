// Phần giao diện dùng chung của trang Thói quen (Apple Glass P5).
// Chỉ ánh xạ hiển thị — KHÔNG tính chuỗi ngày hay tỷ lệ ở đây (xem `src/lib/habits.ts`).

import type { ReportHabit } from "@/components/habits/types";

/**
 * Màu thẻ thói quen (`accent`, `success`…) → màu NHÓM biểu đồ `--rg-N` của ô icon.
 * `error` không dùng đỏ: ô icon là màu nhận diện, không phải trạng thái xấu.
 */
const RG: Record<string, number> = { accent: 1, success: 2, warning: 3, info: 4, error: 5, primary: 6 };
export const rgOf = (color: string) => RG[color] ?? 1;

/** Đơn vị của chuỗi: thói quen theo ngày đếm ngày, theo tuần đếm tuần… */
export function streakUnit(period: string): { en: string; vi: string } {
  if (period === "week") return { en: "wk", vi: "tuần" };
  if (period === "month") return { en: "mo", vi: "tháng" };
  return { en: "d", vi: "ngày" };
}

/** Nguồn tự đếm, nói ngắn gọn để chen vào dòng phụ. */
export const AUTO_SHORT: Record<string, { en: string; vi: string }> = {
  review: { en: "card reviews", vi: "thẻ đã ôn" },
  focus: { en: "the Timer", vi: "Bấm giờ" },
  noSpend: { en: "the spending log", vi: "sổ chi tiêu" },
};

/** Phần ngày của một ngày trong lưới, theo kiểu bản đồ nhiệt. */
export interface DayFrac {
  /** Tỷ lệ thói quen xong trong ngày (0–1); null = chưa có số liệu. */
  f: number | null;
  /** Mọi thói quen có lịch hôm đó đều đánh dấu nghỉ. */
  rest: boolean;
}

/**
 * Từ lưới báo cáo (`cells`: -1 ngoài lịch · 0 chưa · 1 dở · 2 xong · 3 nghỉ) suy ra
 * tỷ lệ "xong" mỗi ngày. CHỈ thói quen xây theo ngày: thói quen theo tuần/tháng không
 * có khái niệm "xong ngày này" (ô của nó sáng cả tuần). Các ngày trước ngày đầu tiên
 * có bất kỳ hoạt động nào là "chưa có số liệu", không phải "bỏ lỡ".
 */
export function dayFractions(days: string[], habits: ReportHabit[]): Map<string, DayFrac> {
  const daily = habits.filter((h) => h.kind === "build" && h.period === "day");
  const out = new Map<string, DayFrac>();
  let first = days.findIndex((_, i) => daily.some((h) => h.cells[i] === 1 || h.cells[i] === 2 || h.cells[i] === 3));
  if (first < 0) first = days.length;
  days.forEach((iso, i) => {
    if (i < first) return void out.set(iso, { f: null, rest: false });
    let counted = 0, done = 0, rested = 0;
    for (const h of daily) {
      const c = h.cells[i];
      if (c === 0 || c === 1 || c === 2) counted++;
      if (c === 2) done++;
      if (c === 3) rested++;
    }
    out.set(iso, counted > 0 ? { f: done / counted, rest: false } : { f: null, rest: rested > 0 });
  });
  return out;
}
