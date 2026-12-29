// Chi phí nhà ở theo từng khoản: phí quản lý, gửi xe ô tô, gửi xe máy, nước, điện.
//
// Phiếu của toà nhà gộp nhiều khoản trong MỘT giao dịch (nhóm phụ "Management Fee"),
// nên phải tách theo dòng hàng, không theo nhóm phụ. Hai bẫy đã gặp trong sổ thật:
//   • hoá đơn điện quét ảnh có dòng hàng CHƯA thuế, tổng hoá đơn mới là tiền đã trả
//     → chia đều phần chênh cho các dòng để cộng lại luôn bằng `totalAmount`;
//   • "Gửi xe oto" có hai cách mã hoá dấu tiếng Việt → bỏ dấu rồi mới so.
//
// Tháng tính theo NGÀY TRÊN PHIẾU, cùng luật với phần còn lại của tab Chi tiêu.
// File này không import prisma hay React để kiểm được bằng node.

export type HousingKind = "management" | "car" | "moto" | "water" | "electricity" | "other";
/** Thứ tự xếp chồng từ dưới lên: khoản cố định ở đáy, khoản lên xuống ở trên. */
export const HOUSING_KINDS: HousingKind[] = ["management", "car", "moto", "water", "electricity", "other"];

/** Hai loại phiếu đến đều hằng tháng; vắng một tháng là sổ thiếu, không phải tháng rẻ. */
export type BillSource = "electricity" | "building";
export const BILL_SOURCES: BillSource[] = ["building", "electricity"];

export interface HousingPart { kind: HousingKind; amount: number; /** m³, kWh, m²; null = phiếu không ghi. */ qty: number | null }
export interface HousingBill { id: string; date: string; source: BillSource | null; parts: HousingPart[] }

export interface HousingTx {
  id: string;
  date: Date;
  type: string;
  supplier: string | null;
  subGroup: string | null;
  totalAmount: number;
  items: { productName: string; quantity: number; totalPrice: number }[];
}

const plain = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

const RULES: [HousingKind, RegExp][] = [
  ["car", /\bo ?to\b|\bxe hoi\b|\bcar park/],
  ["moto", /\bxe (gan )?may\b|\bmotorbike\b/],
  ["water", /^nuoc$|^tien nuoc|nuoc sinh hoat|cap nuoc|^water\b/],
  ["electricity", /^dien$|^tien dien|dien tieu thu|dien sinh hoat|dien nang|^electricity\b/],
  ["management", /quan ly|management fee|phi dich vu/],
];
export function kindOf(name: string | null | undefined): HousingKind | null {
  const s = plain(name);
  // "Sửa máy nước nóng", "bảo dưỡng ô tô" không phải phí hằng tháng.
  if (!s || /\b(sua|bao duong|lap dat|thay|mua)\b/.test(s)) return null;
  return RULES.find(([, re]) => re.test(s))?.[0] ?? null;
}

/** Tiền lãi và gốc mua nhà thuộc tab Nợ. */
export const isMortgage = (sub: string | null) => plain(sub).startsWith("mortgage");

export function toBills(txs: HousingTx[]): HousingBill[] {
  return txs.filter((t) => !isMortgage(t.subGroup)).map((t) => {
    const sign = t.type.trim().toLowerCase() === "refund" ? -1 : 1;
    const total = Math.abs(t.totalAmount);
    const byTx = kindOf(t.subGroup) ?? kindOf(t.supplier) ?? "other";
    const sum = t.items.reduce((s, l) => s + l.totalPrice, 0);
    const lines = sum > 0
      ? t.items.map((l) => ({
          // Phiếu chỉ có một dòng thì nhóm phụ nói rõ hơn tên dòng; phiếu nhiều dòng thì ngược lại.
          kind: kindOf(l.productName) ?? (t.items.length === 1 ? byTx : "other"),
          amount: (l.totalPrice / sum) * total,
          qty: l.quantity > 0 && l.quantity !== 1 ? l.quantity : null,
        }))
      : [{ kind: byTx, amount: total, qty: null }];

    const merged = new Map<HousingKind, HousingPart>();
    for (const l of lines) {
      const cur = merged.get(l.kind);
      if (cur) { cur.amount += l.amount; cur.qty = cur.qty !== null && l.qty !== null ? cur.qty + l.qty : cur.qty ?? l.qty; }
      else merged.set(l.kind, { ...l });
    }
    const parts = [...merged.values()].map((p) => ({ ...p, amount: Math.round(p.amount) * sign, qty: sign < 0 ? null : p.qty }));
    // Làm tròn từng phần có thể lệch vài đồng: dồn vào phần lớn nhất.
    const off = sign * total - parts.reduce((s, p) => s + p.amount, 0);
    if (off) parts.reduce((a, p) => (Math.abs(p.amount) > Math.abs(a.amount) ? p : a)).amount += off;
    const source = sign < 0 ? null : parts.some((p) => p.kind === "management") ? "building" : parts.some((p) => p.kind === "electricity") ? "electricity" : null;
    return { id: t.id, date: t.date.toISOString().slice(0, 10), source, parts };
  });
}

export interface HousingPeriod {
  key: string;
  total: number;
  amount: Partial<Record<HousingKind, number>>;
  qty: Partial<Record<HousingKind, number>>;
  /** Loại phiếu có trong kỳ. */
  has: BillSource[];
}
const blank = (key: string): HousingPeriod => ({ key, total: 0, amount: {}, qty: {}, has: [] });

/** Gộp theo tháng. Chỉ có tháng nào CÓ phiếu. */
export function byMonth(bills: HousingBill[]): Map<string, HousingPeriod> {
  const out = new Map<string, HousingPeriod>();
  for (const b of bills) {
    const key = b.date.slice(0, 7);
    const p = out.get(key) ?? blank(key);
    for (const x of b.parts) {
      p.total += x.amount;
      p.amount[x.kind] = (p.amount[x.kind] ?? 0) + x.amount;
      if (x.qty !== null) p.qty[x.kind] = (p.qty[x.kind] ?? 0) + x.qty;
    }
    if (b.source && !p.has.includes(b.source)) p.has.push(b.source);
    out.set(key, p);
  }
  return out;
}

/** Tháng đầu tiên của mỗi loại phiếu; trước đó là chưa ghi sổ, không phải thiếu. */
export function firstBill(bills: HousingBill[]): Partial<Record<BillSource, string>> {
  const out: Partial<Record<BillSource, string>> = {};
  for (const b of bills) if (b.source && (!out[b.source] || b.date.slice(0, 7) < out[b.source]!)) out[b.source] = b.date.slice(0, 7);
  return out;
}

/** Phiếu tháng này thường về trong nửa đầu tháng; sớm hơn thì chưa gọi là thiếu. */
const BILL_BY = 15;

/** Loại phiếu đáng ra phải có trong `month` mà sổ chưa thấy. */
export function missingIn(month: string, months: Map<string, HousingPeriod>, first: Partial<Record<BillSource, string>>, today: string): BillSource[] {
  const now = today.slice(0, 7);
  if (month > now || (month === now && Number(today.slice(8, 10)) < BILL_BY)) return [];
  const has = months.get(month)?.has ?? [];
  return BILL_SOURCES.filter((s) => first[s] && first[s]! <= month && !has.includes(s));
}

/**
 * Trung bình một tháng của từng năm. Mỗi khoản chia cho số tháng CÓ loại phiếu của nó,
 * nên năm ghi thiếu phiếu không trông như năm rẻ.
 */
export function byYear(months: Map<string, HousingPeriod>): (HousingPeriod & { bills: Record<BillSource, number> })[] {
  const years = new Map<string, HousingPeriod[]>();
  for (const p of months.values()) years.set(p.key.slice(0, 4), [...(years.get(p.key.slice(0, 4)) ?? []), p]);
  return [...years].sort((a, b) => a[0].localeCompare(b[0])).map(([key, list]) => {
    const bills = { building: list.filter((p) => p.has.includes("building")).length, electricity: list.filter((p) => p.has.includes("electricity")).length };
    const out = { ...blank(key), bills, has: BILL_SOURCES.filter((s) => bills[s] > 0) };
    for (const k of HOUSING_KINDS) {
      const n = (k === "electricity" ? bills.electricity : bills.building) || list.length;
      const sum = list.reduce((s, p) => s + (p.amount[k] ?? 0), 0);
      if (sum) { out.amount[k] = Math.round(sum / n); out.total += out.amount[k]!; }
    }
    return out;
  });
}

/** Hai kỳ chỉ so tổng được khi có cùng loại phiếu. */
export const comparable = (a: HousingPeriod | undefined, b: HousingPeriod | undefined): boolean =>
  !!a && !!b && a.has.length > 0 && BILL_SOURCES.every((s) => a.has.includes(s) === b.has.includes(s));

/** Khoản góp nhiều nhất vào chênh lệch, cùng chiều với chênh lệch chung. */
export function mainCause(a: HousingPeriod, b: HousingPeriod): { kind: HousingKind; diff: number } | null {
  const way = Math.sign(a.total - b.total);
  if (!way) return null;
  const all = HOUSING_KINDS.map((kind) => ({ kind, diff: (a.amount[kind] ?? 0) - (b.amount[kind] ?? 0) }));
  return all.filter((x) => Math.sign(x.diff) === way).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))[0] ?? null;
}

/** Lần đổi giá gần nhất của một khoản cố định: ba phiếu liền một giá, rồi một giá khác giữ tới nay (từ ba phiếu). */
export function lastStep(kind: HousingKind, months: Map<string, HousingPeriod>, upTo: string): { month: string; from: number; to: number } | null {
  const seen = [...months.values()].filter((p) => p.key <= upTo && p.amount[kind]).sort((a, b) => a.key.localeCompare(b.key));
  const v = seen.map((p) => p.amount[kind]!);
  let i = v.length - 1;
  while (i > 0 && v[i - 1] === v[v.length - 1]) i--;
  if (i < 3 || v.length - i < 3 || v[i - 2] !== v[i - 1] || v[i - 3] !== v[i - 1]) return null;
  return { month: seen[i].key, from: v[i - 1], to: v[i] };
}

/** Tháng mở sẵn: tháng đang xem nếu đủ phiếu, không thì tháng đủ phiếu gần nhất trước đó. */
export function defaultMonth(month: string, months: Map<string, HousingPeriod>, first: Partial<Record<BillSource, string>>): string | null {
  const past = [...months.keys()].filter((m) => m <= month).sort().reverse();
  const due = (m: string) => BILL_SOURCES.filter((s) => first[s] && first[s]! <= m);
  return past.find((m) => due(m).length > 0 && due(m).every((s) => months.get(m)!.has.includes(s))) ?? past[0] ?? null;
}
