/**
 * "Hôm nay" cho route handler: ngày do trình duyệt gửi lên (`?today=YYYY-MM-DD`).
 *
 * Máy chủ chạy UTC, nên từ 00:00 tới 07:00 giờ Việt Nam ngày của nó còn là hôm
 * qua: số ngày đã qua, trung bình ngày và "hôm nay" đều lệch một ngày. Chỉ nhận
 * ngày lệch tối đa một ngày so với UTC (mọi múi giờ đều nằm trong đó); giá trị
 * khác coi như không gửi.
 *
 * Trả về mốc 00:00 UTC của ngày ấy, cùng quy ước với cột `Transaction.date`.
 */
export function clientToday(param: string | null, now = new Date()): Date {
  const utcDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const t = Date.parse(`${param}T00:00:00Z`);
    if (Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === param && Math.abs(t - utcDay) <= 86400000) {
      return new Date(t);
    }
  }
  return new Date(utcDay);
}
