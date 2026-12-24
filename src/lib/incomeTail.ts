/**
 * Tiền của các nơi trả KHÔNG có màu riêng trên biểu đồ chồng, gộp thành "Nơi khác".
 *
 * Phải loại theo TÊN, không cắt theo vị trí: danh sách nơi trả xếp theo "mới
 * nhất trước" còn bốn nơi có màu riêng chọn theo tổng tiền. Bản cũ dùng
 * `slice(4)` trên danh sách thứ nhất, nên có nơi bị cộng hai lần và có nơi rơi
 * mất: tháng thu 86,5tr vẽ thành 161,5tr (24/12/2026).
 */
export function tailAmount(all: string[], named: string[], amountOf: (name: string) => number): number {
  const own = new Set(named);
  return all.reduce((sum, name) => (own.has(name) ? sum : sum + amountOf(name)), 0);
}
