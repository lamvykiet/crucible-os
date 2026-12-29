// "Theo dõi từng nhóm chi" (tab Chi tiêu): một bộ phép tính cho mọi nhóm, từ cùng sổ
// rút gọn với `explore.ts`. Nhà ở có thêm phần tách phiếu ở `housing.ts`.
//
// BA LUẬT rút từ sổ thật (đừng bỏ, số sẽ nói sai):
//   • Khoản mua lớn một lần (điện thoại, máy tính) tách riêng: để chung thì mọi tháng
//     khác bị ép thấp và "trung bình" không còn là mức thường.
//   • Chỉ so hai kỳ khi SỐ KHOẢN đã ghi tương đương. Một năm ghi thưa, một
//     năm ghi đủ thì chênh lệch là do ghi sổ, không phải do tiêu.
//   • "Thiếu phiếu" chỉ dành cho Nhà ở; tháng không mua xăng là bình thường.
//
// File này không import prisma hay React để kiểm được bằng node.

import { countOf, dayOf, dimKey, monthOf, PROJECT_PREFIX, type LedgerRow } from "./explore";

export const HOUSING = "Housing";
/** Đi chợ và ăn ngoài xem chung; danh mục trong sổ giữ nguyên hai nhóm. */
export const FOOD = "food";
export const FOOD_GROUPS = ["Food & Dining", "Groceries"];
export const OTHER = "__other";
/** Ba nhóm luôn có nút riêng. Lãi vay có tab Nợ nên xếp cuối danh sách. */
export const MAIN = [HOUSING, FOOD, "Transportation"];
const LAST = "Debt & Installments";

export interface TrackPeriod {
  key: string;
  total: number;
  /** Số giao dịch, không tính hoàn tiền. */
  count: number;
  amount: Record<string, number>;
  counts: Record<string, number>;
  /** m³, kWh, m²: chỉ Nhà ở có. */
  qty: Record<string, number>;
}
export type Periods = Map<string, TrackPeriod>;

export const scopeOf = (r: LedgerRow) => {
  const g = dimKey("group", r);
  return FOOD_GROUPS.includes(g) ? FOOD : g;
};
/** Danh mục trong sổ thuộc một nhóm đang xem. Dự án và lãi vay không đặt ngân sách ở đây: ngân sách nợ gồm cả trả gốc. */
export const budgetGroups = (scope: string) => (scope === FOOD ? FOOD_GROUPS : scope === LAST || scope.startsWith(PROJECT_PREFIX) ? [] : [scope]);
export const spending = (rows: LedgerRow[]) => rows.filter((r) => r.kind === "expense" || r.kind === "refund");

/** Gộp theo kỳ (tháng, hoặc năm khi `size` = 4) và theo khoản. */
export function byTrack(rows: LedgerRow[], keyOf: (r: LedgerRow) => string, size: 4 | 7 = 7): Periods {
  const out: Periods = new Map();
  const seen = new Set<string>();
  for (const r of rows) {
    const key = r.date.slice(0, size), k = keyOf(r);
    const p = out.get(key) ?? { key, total: 0, count: 0, amount: {}, counts: {}, qty: {} };
    p.total += r.amount;
    p.amount[k] = (p.amount[k] ?? 0) + r.amount;
    // Một giao dịch chia nhiều phần vẫn là một lần.
    if (r.kind !== "refund") {
      if (!seen.has(`${key}|${r.id}`)) p.count++;
      if (!seen.has(`${key}|${r.id}|${k}`)) p.counts[k] = (p.counts[k] ?? 0) + 1;
      seen.add(`${key}|${r.id}`).add(`${key}|${r.id}|${k}`);
    }
    out.set(key, p);
  }
  return out;
}

const BIG = 5_000_000;
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * Giao dịch mua lớn một lần: từ 5 triệu, vượt một tháng bình thường, và khoản đó
 * không lặp lại đều (có mặt trong nhiều nhất ba tháng). Học phí hằng tháng không dính.
 */
export function bigBuys(rows: LedgerRow[]): Set<string> {
  const usual = median([...byTrack(rows, () => "").values()].map((p) => p.total));
  const months = new Map<string, Set<string>>();
  const place = (r: LedgerRow) => `${dimKey("group", r)}|${r.sub}`;
  for (const r of rows) months.set(place(r), (months.get(place(r)) ?? new Set()).add(monthOf(r.date)));
  return new Set(rows.filter((r) => r.kind === "expense" && r.whole >= Math.max(BIG, usual) && months.get(place(r))!.size <= 3).map((r) => r.id));
}

/** Các nhóm: ba nhóm chính, rồi nhóm ghi đều nhất trước, lãi vay cuối cùng. */
export function rankScopes(rows: LedgerRow[]): string[] {
  const m = new Map<string, { months: Set<string>; total: number }>();
  for (const r of rows) {
    const s = m.get(scopeOf(r)) ?? { months: new Set<string>(), total: 0 };
    s.months.add(monthOf(r.date));
    s.total += r.amount;
    m.set(scopeOf(r), s);
  }
  const place = (k: string) => (MAIN.includes(k) ? MAIN.indexOf(k) : k === LAST ? MAIN.length + 1 : MAIN.length);
  return [...m].sort((a, b) => place(a[0]) - place(b[0]) || b[1].months.size - a[1].months.size || b[1].total - a[1].total).map(([k]) => k);
}

/** Khoản có tên: nhiều tiền nhất cả sổ đứng trước; chỉ có năm màu, còn lại gộp vào "Khác". */
export function topTracks(rows: LedgerRow[], keyOf: (r: LedgerRow) => string, max = 5): { keep: string[]; rest: string[] } {
  const m = new Map<string, number>();
  for (const r of rows) m.set(keyOf(r), (m.get(keyOf(r)) ?? 0) + r.amount);
  const all = [...m].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return { keep: all.slice(0, max), rest: all.slice(max) };
}

/** Hai kỳ ghi sổ dày tương đương nhau thì mới so được số tiền. */
export const alike = (a: number, b: number) => a > 0 && b > 0 && a / b <= 2 && b / a <= 2;

/** Kỳ trước ghi chưa bằng nửa số khoản của kỳ này: phần trăm khi đó đo việc ghi sổ, không đo tiền. */
export const tooThin = (now: number, before: number) => before * 2 < now;
/** Số giao dịch chi của một tháng; `cut` để đếm tới cùng ngày. */
export const spendCount = (rows: LedgerRow[], month: string, cut: number | null = null) =>
  countOf(spending(rows).filter((r) => monthOf(r.date) === month && (cut === null || dayOf(r.date) <= cut)));

export interface Usual { months: number; total: number; count: number; amount: Record<string, number> }
/** Trung bình tối đa sáu tháng có ghi ngay trước `month`; cần ít nhất ba. */
export function usualBefore(months: Periods, month: string): Usual | null {
  const list = [...months.values()].filter((p) => p.key < month && p.count > 0).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 6);
  if (list.length < 3) return null;
  const amount: Record<string, number> = {};
  for (const p of list) for (const [k, v] of Object.entries(p.amount)) amount[k] = (amount[k] ?? 0) + v / list.length;
  return { months: list.length, total: list.reduce((s, p) => s + p.total, 0) / list.length, count: list.reduce((s, p) => s + p.count, 0) / list.length, amount };
}

/** Gợi ý ngân sách: mức thường, làm tròn lên 50 nghìn. */
export function suggestBudget(months: Periods, month: string): number | null {
  const u = usualBefore(months, month);
  return u && u.total > 0 ? Math.ceil(u.total / 50_000) * 50_000 : null;
}

/** Khoản góp nhiều nhất vào chênh lệch, cùng chiều với chênh lệch chung. */
export function causeOf(now: Record<string, number>, before: Record<string, number>): { key: string; diff: number } | null {
  const all = [...new Set([...Object.keys(now), ...Object.keys(before)])].map((key) => ({ key, diff: (now[key] ?? 0) - (before[key] ?? 0) }));
  const way = Math.sign(all.reduce((s, x) => s + x.diff, 0));
  return all.filter((x) => way && Math.sign(x.diff) === way).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0] ?? null;
}

/** Nơi chi nhiều nhất. */
export function topPlaces(rows: LedgerRow[], n = 4): { who: string; amount: number; count: number }[] {
  const m = new Map<string, { amount: number; ids: Set<string> }>();
  for (const r of rows) {
    const p = m.get(r.who) ?? { amount: 0, ids: new Set<string>() };
    p.amount += r.amount;
    if (r.kind !== "refund") p.ids.add(r.id);
    m.set(r.who, p);
  }
  return [...m].map(([who, p]) => ({ who, amount: p.amount, count: p.ids.size })).filter((p) => p.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, n);
}

export interface Block { x: number; y: number; w: number; h: number }
/** Chia khung W × H thành các mảng có diện tích đúng tỷ lệ, càng vuông càng tốt. `values` dương, xếp giảm dần. */
export function blocksOf(values: number[], W: number, H: number): Block[] {
  const sum = values.reduce((a, v) => a + v, 0);
  if (!(sum > 0) || W <= 0 || H <= 0) return [];
  const area = values.map((v) => (v / sum) * W * H);
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, v) => a + v, 0);
    return Math.max((side * side * Math.max(...row)) / (s * s), (s * s) / (side * side * Math.min(...row)));
  };
  const out: Block[] = [];
  let x = 0, y = 0, w = W, h = H, i = 0;
  while (i < area.length) {
    const side = Math.min(w, h);
    const row = [area[i++]];
    while (i < area.length && worst([...row, area[i]], side) <= worst(row, side)) row.push(area[i++]);
    const thick = row.reduce((a, v) => a + v, 0) / side;
    let at = 0;
    for (const v of row) {
      const len = v / thick;
      out.push(w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick });
      at += len;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out;
}
