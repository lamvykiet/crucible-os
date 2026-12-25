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
export type View = "rank" | "why" | "time" | "cum" | "heat";
export type Span = "1" | "3" | "6" | "y" | "12";
export type Against = "prev" | "year" | "none";
export type Measure = "sum" | "count" | "avg";
export type Filter = [Dim, string];

export interface Query {
  dim: Dim;
  view: View;
  span: Span;
  against: Against;
  measure: Measure;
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
export function measureOf(rows: LedgerRow[], m: Measure): number {
  if (m === "count") return countOf(rows);
  if (m === "sum") return sumOf(rows);
  const n = countOf(rows);
  return n ? sumOf(rows) / n : 0;
}

const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const monthOf = (iso: string) => iso.slice(0, 7);

/** Ngày cắt của tháng `month` khi hôm nay là `today` (YYYY-MM-DD); `null` = tháng đã trọn. */
export const cutOf = (month: string, today: string) => sameDayCut(month, new Date(`${today}T00:00:00Z`));

const monthsBack = (end: string, n: number, shift = 0) =>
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
  /** Theo thước đang chọn. */
  now: number;
  was: number;
  /** Luôn là tiền. */
  sum: number;
  wasSum: number;
  count: number;
}

export interface Slice {
  side: Side;
  query: Query;
  measure: Measure;
  /** Các tháng của kỳ này và của kỳ đối chiếu (rỗng khi không so). */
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
/** Hai kiểu xem này chỉ có nghĩa với số tiền. */
export const moneyOnly = (v: View) => v === "why" || v === "cum";

export function slice(ledger: LedgerRow[], side: Side, q: Query, month: string, today: string): Slice {
  const n = spanLength(q.span, month);
  const measure = moneyOnly(q.view) ? "sum" : q.measure;
  const months = monthsBack(month, n);
  const againstMonths = q.against === "none" ? [] : monthsBack(month, n, q.against === "year" ? 12 : n);
  const first = firstMonth(ledger, side);
  const comparable = againstMonths.length > 0 && first !== null && againstMonths[0] >= first;
  const cutDay = cutOf(month, today);

  const match = (r: LedgerRow) => isSide(side, r) && q.filters.every(([d, k]) => dimKey(d, r) === k);
  const inNow = new Set(months);
  const inWas = new Set(comparable ? againstMonths : []);
  const lastWas = againstMonths[againstMonths.length - 1];
  const rows: LedgerRow[] = [];
  const before: LedgerRow[] = [];
  for (const r of ledger) {
    if (!match(r)) continue;
    const m = monthOf(r.date);
    if (inNow.has(m)) rows.push(r);
    // Chỉ tháng CUỐI của kỳ đối chiếu bị cắt: các tháng trước nó đều đã trọn ở cả hai kỳ.
    if (inWas.has(m) && (cutDay === null || m !== lastWas || dayOf(r.date) <= cutDay)) before.push(r);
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
    key, rows: a, now: measureOf(a, measure), was: measureOf(b, measure), sum: sumOf(a), wasSum: sumOf(b), count: countOf(a),
  }));
  const order = ORDERED[q.dim];
  items.sort(order ? (x, y) => order.indexOf(x.key) - order.indexOf(y.key) : (x, y) => y.now - x.now || y.was - x.was);

  return {
    side, query: q, measure, months, againstMonths, comparable, cutDay, rows, before, items,
    total: sumOf(rows), totalBefore: sumOf(before), count: countOf(rows), first,
  };
}

/** Các cột thời gian của một lát: từng ngày khi xem một tháng, từng tháng khi xem nhiều tháng. */
export function timeBuckets(s: Slice): { key: string; day: number | null }[] {
  if (s.months.length > 1) return s.months.map((key) => ({ key, day: null }));
  const last = Math.max(s.cutDay ?? daysIn(s.months[0]), 1, ...s.rows.map((r) => dayOf(r.date)));
  return Array.from({ length: last }, (_, i) => ({ key: `${s.months[0]}-${String(i + 1).padStart(2, "0")}`, day: i + 1 }));
}
export const inBucket = (key: string) => (r: LedgerRow) => (key.length > 7 ? r.date === key : monthOf(r.date) === key);

/** Cộng dồn; kỳ đối chiếu lấy TRỌN để thấy nó đi tới đâu, `null` ở chỗ chưa tới. */
export function runningTotals(ledger: LedgerRow[], s: Slice): { now: (number | null)[]; was: (number | null)[]; labels: string[] } {
  const one = s.months.length === 1;
  const len = one ? 31 : s.months.length;
  const upto = timeBuckets(s).length;
  const run = (rows: LedgerRow[], months: string[], to: number) => {
    const v = new Array<number>(len).fill(0);
    for (const r of rows) v[one ? dayOf(r.date) - 1 : months.indexOf(monthOf(r.date))] += r.amount;
    let acc = 0;
    return v.map((x, i) => ((acc += x), i < to ? acc : null));
  };
  const was = !s.comparable
    ? []
    : one
      ? run(
          ledger.filter((r) => isSide(s.side, r) && monthOf(r.date) === s.againstMonths[0] && s.query.filters.every(([d, k]) => dimKey(d, r) === k)),
          s.againstMonths,
          daysIn(s.againstMonths[0])
        )
      : run(s.before, s.againstMonths, len);
  return { now: run(s.rows, s.months, upto), was, labels: one ? Array.from({ length: 31 }, (_, i) => String(i + 1)) : s.months };
}

/** Bấm vào một dòng: thêm bộ lọc và nhảy sang chiều soi tiếp hợp lý nhất. */
const NEXT: Record<Dim, Dim[]> = {
  group: ["who", "sub", "dow"], sub: ["who", "dow", "account"], who: ["sub", "dow", "account"], scope: ["group", "source", "who"],
  account: ["group", "source", "who"], dow: ["group", "who"], size: ["who", "group"], source: ["who", "sub", "account"],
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
  dim: side === "in" ? "source" : "group", view: "rank", span: "1", against: "prev", measure: "sum", filters: [],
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

/** Lên xuống nhiều hay ít: độ lệch chuẩn chia trung bình. 0 = đều tăm tắp. */
export function unevenness(values: number[]): number {
  const mean = values.reduce((s, v) => s + v, 0) / (values.length || 1);
  if (!mean) return 0;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length) / Math.abs(mean);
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
