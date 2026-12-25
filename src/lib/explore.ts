// Phân tích thu chi đa chiều: MỘT bộ phép tính cho ba tab Tổng quan, Thu nhập, Chi tiêu.
//
// Máy chủ trả sổ rút gọn một lần (`api/finance/explore`); mọi lát cắt (theo nhóm,
// nơi chi, tài khoản, thứ trong tuần… × khoảng × mốc so × bộ lọc) tính ở trình
// duyệt từ đúng sổ đó, nên đổi tháng hay đổi chiều không phải tải lại, và con số ở
// đầu trang không thể khác con số trong bảng phân tích.
//
// QUY ƯỚC (cùng luật với api/finance/dashboard, breakdown, compare)
//   • Chi tiêu = Expense − Refund. Trả gốc nợ (Transfer, source = "debt") là tiền
//     ra nhưng KHÔNG phải chi tiêu.
//   • Tháng đang chạy chỉ so với CÙNG SỐ NGÀY của kỳ đối chiếu (`sameDayCut`).
//   • Một giao dịch chia cho dự án thì tách thành từng PHẦN: phần dự án và phần
//     cá nhân. Đếm số lần thì đếm theo giao dịch, không theo phần.
//
// File này KHÔNG import prisma hay React để kiểm được bằng node.

import { sameDayCut } from "./periods";
import { shiftMonth } from "./budgets";

export type Side = "in" | "out";
export type RowKind = "income" | "expense" | "refund" | "principal";

/** Một phần của một giao dịch. `amount` đã mang dấu: hoàn tiền là số âm. */
export interface LedgerRow {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  kind: RowKind;
  who: string;
  amount: number;
  /** Trị tuyệt đối của CẢ giao dịch, để xếp cỡ khoản. */
  whole: number;
  group: string;
  sub: string;
  account: string;
  /** Tên dự án; rỗng = phần cá nhân. */
  project: string;
}

// ---------------------------------------------------------------------------
// Chiều
// ---------------------------------------------------------------------------

export type Dim = "group" | "source" | "sub" | "who" | "scope" | "account" | "dow" | "size";
/** ring: vòng cung · bubble: bong bóng · year: 12 tháng · calendar: lịch · compare: so sánh. */
export type View = "ring" | "bubble" | "year" | "calendar" | "compare";
export type Span = "1" | "3" | "6" | "y" | "12";
/** prev: kỳ liền trước · avg: trung bình ba kỳ trước · year: cùng kỳ năm trước. */
export type Against = "prev" | "avg" | "year";
export type Filter = [Dim, string];

export interface Query {
  dim: Dim;
  view: View;
  span: Span;
  against: Against;
  filters: Filter[];
}

export const DIMS: Record<Side, Dim[]> = {
  out: ["group", "sub", "who", "scope", "account", "dow", "size"],
  in: ["source", "sub", "who", "scope", "account"],
};

/** Khoá của phần dự án trong chiều Nhóm: không trùng tên nhóm nào. */
export const PROJECT_PREFIX = "project:";
export const SALARY_GROUP = "Main Income";
const BUSINESS_GROUPS = new Set(["Side Income", "Business"]);
const SIZE_STEPS = [100_000, 500_000, 1_000_000, 5_000_000];
/** Chiều có thứ tự tự nhiên: liệt kê theo thứ tự đó, không theo số tiền. */
export const ORDERED: Partial<Record<Dim, string[]>> = {
  dow: ["0", "1", "2", "3", "4", "5", "6"],
  size: ["0", "1", "2", "3", "4"],
};

/** 0 = thứ Hai … 6 = Chủ nhật. */
export const weekdayOf = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

/** salary: lương thưởng · business: nghề phụ, bán hàng, tiền của dự án · other: lãi, quà… */
export type IncomeSource = "salary" | "business" | "other";
export function incomeSource(r: LedgerRow): IncomeSource {
  if (r.project || BUSINESS_GROUPS.has(r.group)) return "business";
  return r.group === SALARY_GROUP ? "salary" : "other";
}

/** Khoá (không phải nhãn) của một dòng theo một chiều. Rỗng = chưa ghi. */
export function dimKey(dim: Dim, r: LedgerRow): string {
  switch (dim) {
    case "group": return r.project ? PROJECT_PREFIX + r.project : r.group;
    case "source": return incomeSource(r);
    case "sub": return r.sub;
    case "who": return r.who;
    case "scope": return r.project ? "project" : "own";
    case "account": return r.account;
    case "dow": return String(weekdayOf(r.date));
    case "size": {
      const i = SIZE_STEPS.findIndex((s) => r.whole < s);
      return String(i < 0 ? SIZE_STEPS.length : i);
    }
  }
}

const isSide = (side: Side, r: LedgerRow) =>
  side === "in" ? r.kind === "income" : r.kind === "expense" || r.kind === "refund";

// ---------------------------------------------------------------------------
// Đo
// ---------------------------------------------------------------------------

export const sumOf = (rows: LedgerRow[]) => rows.reduce((s, r) => s + r.amount, 0);
/** Số GIAO DỊCH (không tính hoàn tiền); giao dịch chia nhiều phần vẫn là một lần. */
export const countOf = (rows: LedgerRow[]) => new Set(rows.filter((r) => r.kind !== "refund").map((r) => r.id)).size;

export const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
export const dayOf = (iso: string) => Number(iso.slice(8, 10));
export const monthOf = (iso: string) => iso.slice(0, 7);

/** Ngày cắt của tháng `month` khi hôm nay là `today` (YYYY-MM-DD); `null` = tháng đã trọn. */
export const cutOf = (month: string, today: string) => sameDayCut(month, new Date(`${today}T00:00:00Z`));

export const monthsBack = (end: string, n: number, shift = 0) =>
  Array.from({ length: n }, (_, i) => shiftMonth(end, -(n - 1 - i) - shift));

/** Tháng đầu tiên có dữ liệu của một phía; `null` khi chưa có gì. */
export function firstMonth(rows: LedgerRow[], side: Side): string | null {
  let first: string | null = null;
  for (const r of rows) if (isSide(side, r) && (!first || r.date < first)) first = r.date;
  return first ? monthOf(first) : null;
}

/** 12 tháng để vẽ: tới tháng hiện tại, hoặc tới tháng đang xem khi nó cũ hơn khung đó. */
export function chartMonths(month: string, today: string): string[] {
  const now = monthsBack(monthOf(today), 12);
  return now.includes(month) ? now : monthsBack(month, 12);
}

export interface MonthFigures {
  month: string;
  income: number;
  salary: number;
  business: number;
  other: number;
  spend: number;
  own: number;
  project: number;
  principal: number;
  /** Chi tiêu + trả gốc. */
  out: number;
  left: number;
}

/** Các con số của một tháng; `cutDay` để cắt tháng đối chiếu về cùng số ngày. */
export function monthFigures(rows: LedgerRow[], month: string, cutDay: number | null = null): MonthFigures {
  const f: MonthFigures = { month, income: 0, salary: 0, business: 0, other: 0, spend: 0, own: 0, project: 0, principal: 0, out: 0, left: 0 };
  for (const r of rows) {
    if (monthOf(r.date) !== month || (cutDay !== null && dayOf(r.date) > cutDay)) continue;
    if (r.kind === "income") {
      f.income += r.amount;
      f[incomeSource(r)] += r.amount;
    } else if (r.kind === "principal") f.principal += r.amount;
    else {
      f.spend += r.amount;
      f[r.project ? "project" : "own"] += r.amount;
    }
  }
  f.out = f.spend + f.principal;
  f.left = f.income - f.out;
  return f;
}

// ---------------------------------------------------------------------------
// Lát cắt
// ---------------------------------------------------------------------------

export interface Item {
  key: string;
  rows: LedgerRow[];
  sum: number;
  /** Kỳ đối chiếu; 0 khi không so được. */
  was: number;
  count: number;
}

export interface Slice {
  side: Side;
  query: Query;
  /** Các tháng của kỳ này và của kỳ đối chiếu. */
  months: string[];
  againstMonths: string[];
  /** Có đủ dữ liệu ở kỳ đối chiếu để so không. */
  comparable: boolean;
  /** Tháng cuối chưa trọn: ngày cắt. */
  cutDay: number | null;
  rows: LedgerRow[];
  before: LedgerRow[];
  items: Item[];
  total: number;
  totalBefore: number;
  count: number;
  first: string | null;
}

/** Số tháng của khoảng: "y" = từ tháng 1 tới tháng đang xem. */
export const spanLength = (span: Span, month: string) => (span === "y" ? Number(month.slice(5, 7)) : Number(span));

/** Dòng thuộc một phía và qua hết các bộ lọc. */
export const matcher = (side: Side, filters: Filter[]) => (r: LedgerRow) => isSide(side, r) && filters.every(([d, k]) => dimKey(d, r) === k);

export function slice(ledger: LedgerRow[], side: Side, q: Query, month: string, today: string): Slice {
  const n = spanLength(q.span, month);
  const months = monthsBack(month, n);
  const periods = q.against === "avg" ? 3 : 1;
  const againstMonths = monthsBack(month, n * periods, q.against === "year" ? 12 : n);
  const first = firstMonth(ledger, side);
  const comparable = first !== null && againstMonths[0] >= first;
  const cutDay = cutOf(month, today);

  const match = matcher(side, q.filters);
  const inNow = new Set(months);
  const inWas = new Set(comparable ? againstMonths : []);
  // Chỉ tháng CUỐI của mỗi kỳ đối chiếu bị cắt: các tháng trước nó đều đã trọn ở cả hai kỳ.
  const lastOnes = new Set(againstMonths.filter((_, i) => (i + 1) % n === 0));
  const rows: LedgerRow[] = [];
  const before: LedgerRow[] = [];
  for (const r of ledger) {
    if (!match(r)) continue;
    const m = monthOf(r.date);
    if (inNow.has(m)) rows.push(r);
    if (inWas.has(m) && (cutDay === null || !lastOnes.has(m) || dayOf(r.date) <= cutDay)) before.push(periods === 1 ? r : { ...r, amount: r.amount / periods });
  }

  const buckets = new Map<string, { a: LedgerRow[]; b: LedgerRow[] }>();
  const put = (r: LedgerRow, k: "a" | "b") => {
    const key = dimKey(q.dim, r);
    const v = buckets.get(key) ?? { a: [], b: [] };
    v[k].push(r);
    buckets.set(key, v);
  };
  rows.forEach((r) => put(r, "a"));
  before.forEach((r) => put(r, "b"));
  const items = [...buckets].map(([key, { a, b }]): Item => ({
    key, rows: a, sum: sumOf(a), was: sumOf(b), count: countOf(a),
  }));
  const order = ORDERED[q.dim];
  items.sort(order ? (x, y) => order.indexOf(x.key) - order.indexOf(y.key) : (x, y) => y.sum - x.sum || y.was - x.was);

  return {
    side, query: q, months, againstMonths, comparable, cutDay, rows, before, items,
    total: sumOf(rows), totalBefore: sumOf(before), count: countOf(rows), first,
  };
}

/** Bấm vào một dòng: thêm bộ lọc và nhảy sang chiều soi tiếp hợp lý nhất. */
const NEXT: Record<Dim, Dim[]> = {
  group: ["sub", "who", "dow"], sub: ["who", "dow", "account"], who: ["sub", "dow", "account"], scope: ["group", "source", "who"],
  account: ["group", "source", "who"], dow: ["group", "who"], size: ["who", "group"], source: ["sub", "who", "account"],
};
export function drill(side: Side, q: Query, key: string): Query {
  const filters: Filter[] = [...q.filters, [q.dim, key]];
  const used = new Set(filters.map((f) => f[0]));
  const dim = [...NEXT[q.dim], ...DIMS[side]].find((d) => DIMS[side].includes(d) && !used.has(d)) ?? q.dim;
  return { ...q, filters, dim };
}
/** Bỏ một bộ lọc: quay về xem theo đúng chiều đó. */
export const undrill = (q: Query, i: number): Query => ({ ...q, dim: q.filters[i][0], filters: q.filters.filter((_, j) => j !== i) });

export const startQuery = (side: Side): Query => ({
  dim: side === "in" ? "source" : "group", view: "ring", span: "1", against: "prev", filters: [],
});

/** Các giao dịch làm nên một lát: gộp các phần của cùng giao dịch lại một dòng. */
export function transactionsOf(rows: LedgerRow[]) {
  const m = new Map<string, LedgerRow & { projects: string[] }>();
  for (const r of rows) {
    const x = m.get(r.id);
    if (!x) m.set(r.id, { ...r, projects: r.project ? [r.project] : [] });
    else {
      x.amount += r.amount;
      if (r.project) x.projects.push(r.project);
    }
  }
  return [...m.values()];
}

/** Cộng dồn từng ngày của một tháng, phần tử 0 = 0. Dừng ở `upTo` (tháng đang chạy). */
export function cumulative(rows: LedgerRow[], side: Side, month: string, upTo: number | null = null): number[] {
  const perDay = new Array<number>((upTo ?? daysIn(month)) + 1).fill(0);
  for (const r of rows) if (isSide(side, r) && monthOf(r.date) === month && dayOf(r.date) < perDay.length) perDay[dayOf(r.date)] += r.amount;
  let acc = 0;
  return perDay.map((v) => (acc += v));
}

/** Khoản cố định: mỗi tháng một lần, đủ bốn tháng liền, lệch nhau không quá `STEADY` lần. */
const STEADY = 1.7;
const FIXED_MONTHS = 4;
/**
 * Khoản cố định trong tháng. Tháng đang chạy: chỉ tính khoản ĐÃ ghi. Khoá là
 * nơi chi + nhóm phụ, vì một nơi có thể vừa thu phí tháng vừa bán lẻ.
 */
export function fixedCosts(rows: LedgerRow[], month: string): LedgerRow[] {
  const ms = monthsBack(month, FIXED_MONTHS);
  const seen = new Map<string, Map<string, LedgerRow[]>>();
  for (const r of rows) {
    if (r.kind !== "expense" || !r.who || !ms.includes(monthOf(r.date))) continue;
    const k = `${r.who}|${r.sub}`;
    const m = seen.get(k) ?? new Map<string, LedgerRow[]>();
    m.set(monthOf(r.date), [...(m.get(monthOf(r.date)) ?? []), r]);
    seen.set(k, m);
  }
  const out: LedgerRow[] = [];
  for (const m of seen.values()) {
    if (m.size < FIXED_MONTHS || [...m.values()].some((list) => countOf(list) !== 1)) continue;
    const sums = [...m.values()].map(sumOf);
    if (Math.max(...sums) <= Math.min(...sums) * STEADY) out.push(...(m.get(month) ?? []));
  }
  return out.sort((a, b) => b.amount - a.amount);
}

/** Chi trung bình MỖI NGÀY theo thứ, trong `n` tháng tới tháng đang xem; bỏ các khoản cố định `skip`. */
export function weekdayAverages(rows: LedgerRow[], month: string, today: string, n: number, skip: (r: LedgerRow) => boolean): number[] {
  const total = new Array<number>(7).fill(0);
  const days = new Array<number>(7).fill(0);
  const ms = monthsBack(month, n);
  const first = firstMonth(rows, "out");
  for (const m of ms) {
    if (!first || m < first) continue;
    for (let d = 1; d <= (cutOf(m, today) ?? daysIn(m)); d++) days[weekdayOf(`${m}-${String(d).padStart(2, "0")}`)] += 1;
  }
  for (const r of rows) {
    const m = monthOf(r.date);
    if (!isSide("out", r) || !ms.includes(m) || dayOf(r.date) > (cutOf(m, today) ?? 31) || skip(r)) continue;
    total[weekdayOf(r.date)] += r.amount;
  }
  return total.map((v, i) => (days[i] ? v / days[i] : 0));
}

/** Tổng từng năm và trung bình từng tháng dương lịch, gộp mọi năm có dữ liệu. */
export function acrossYears(rows: LedgerRow[], side: Side, today: string) {
  const byMonth = new Map<string, number>();
  for (const r of rows) if (isSide(side, r)) byMonth.set(monthOf(r.date), (byMonth.get(monthOf(r.date)) ?? 0) + r.amount);
  const years = new Map<string, number>();
  for (const [m, v] of byMonth) years.set(m.slice(0, 4), (years.get(m.slice(0, 4)) ?? 0) + v);
  const first = firstMonth(rows, side);
  const now = monthOf(today);
  // Tháng đang chạy chưa trọn nên không vào trung bình mùa vụ; tháng trống SAU tháng đầu tiên thì có (thu bằng 0 cũng là dữ kiện).
  const season = Array.from({ length: 12 }, () => ({ total: 0, years: 0 }));
  if (first) {
    for (let m = first; m < now; m = shiftMonth(m, 1)) {
      const s = season[Number(m.slice(5, 7)) - 1];
      s.total += byMonth.get(m) ?? 0;
      s.years += 1;
    }
  }
  return {
    years: [...years].sort((a, b) => a[0].localeCompare(b[0])).map(([year, amount]) => ({ year, amount })),
    season: season.map((s, i) => ({ month: i + 1, avg: s.years ? s.total / s.years : 0, years: s.years })),
  };
}
