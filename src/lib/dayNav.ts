// Lùi / tới từng ngày, từng tuần trên ngày LỊCH dạng "YYYY-MM-DD".
//
// Tính bằng UTC để không vướng giờ máy: ngày lịch không có phần giờ (xem
// localDate.ts). "Hôm nay" luôn do nơi gọi đưa vào — `todayLocalIso()`.

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function addDays(iso: string, n: number): string {
  return new Date(at(iso) + n * DAY).toISOString().slice(0, 10);
}

/** Thứ Hai của tuần chứa ngày này. Chủ nhật thuộc tuần TRƯỚC nó, không phải tuần sau. */
export function mondayOf(iso: string): string {
  const back = (new Date(at(iso)).getUTCDay() + 6) % 7;
  return addDays(iso, -back);
}

/** Đi n ngày nhưng không vượt quá hôm nay. */
export function stepDay(iso: string, n: number, today: string): string {
  const next = addDays(iso, n);
  return next > today ? today : next;
}

/** "2026-12-07" → "07/12" */
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "2026-12-07" → "07/12/2026" */
export const dmy = (iso: string) => `${dm(iso)}/${iso.slice(0, 4)}`;

/** "Thứ Năm, 24/12" */
export function weekdayDate(iso: string, vietnamese: boolean): string {
  const w = new Date(at(iso)).toLocaleDateString(vietnamese ? "vi-VN" : "en-GB", {
    timeZone: "UTC",
    weekday: "long",
  });
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${dm(iso)}`;
}
