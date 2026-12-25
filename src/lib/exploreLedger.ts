// Sổ giao dịch trong DB → sổ rút gọn cho `src/lib/explore.ts`. Chỉ máy chủ dùng: tách
// khỏi explore.ts vì `invoice.ts` kéo theo SDK Gemini, không để lọt vào gói trình duyệt.

import type { LedgerRow, RowKind } from "./explore";
import { normalizeSupplier } from "./invoice";

export interface SourceTx {
  id: string;
  date: Date;
  type: string;
  supplier: string | null;
  totalAmount: number;
  categoryGroup: string | null;
  subGroup: string | null;
  source: string | null;
  accountId: string | null;
  allocations: { amount: number; project: { name: string } }[];
}

function kindOf(type: string, source: string | null): RowKind | null {
  switch (type?.trim().toLowerCase()) {
    case "income": return "income";
    case "expense": return "expense";
    case "refund": return "refund";
    case "transfer": return source === "debt" ? "principal" : null;
    default: return null;
  }
}

/** Sổ giao dịch → sổ rút gọn. Nơi chi gộp theo tên chuẩn hoá, hiện cách viết hay dùng nhất. */
export function toLedger(txs: SourceTx[]): LedgerRow[] {
  const spellings = new Map<string, Map<string, number>>();
  const keyOf = (s: string | null) => normalizeSupplier(s) || (s ?? "").trim();
  for (const t of txs) {
    const k = keyOf(t.supplier);
    const m = spellings.get(k) ?? new Map<string, number>();
    const name = (t.supplier ?? "").trim();
    m.set(name, (m.get(name) ?? 0) + 1);
    spellings.set(k, m);
  }
  const nameOf = new Map([...spellings].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));

  const out: LedgerRow[] = [];
  for (const t of txs) {
    const kind = kindOf(t.type, t.source);
    if (!kind) continue;
    const whole = Math.abs(t.totalAmount);
    const sign = kind === "refund" ? -1 : 1;
    const base = {
      id: t.id,
      date: t.date.toISOString().slice(0, 10),
      kind,
      who: nameOf.get(keyOf(t.supplier)) ?? "",
      whole,
      group: t.categoryGroup || "Other",
      sub: t.subGroup || "",
      account: t.accountId || "",
    };
    // Trả gốc không vào dự án; nhiều phần cùng một dự án thì gộp lại.
    const parts = new Map<string, number>();
    if (kind !== "principal") {
      for (const a of t.allocations) parts.set(a.project.name, (parts.get(a.project.name) ?? 0) + Math.abs(a.amount));
    }
    let left = whole;
    for (const [project, amount] of parts) {
      out.push({ ...base, project, amount: sign * amount });
      left -= amount;
    }
    if (left > 0 || parts.size === 0) out.push({ ...base, project: "", amount: sign * Math.max(0, left) });
  }
  return out;
}
