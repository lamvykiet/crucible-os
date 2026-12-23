// Cộng một danh sách giao dịch thành các con số ghi trên thẻ Ngày và tab Lịch sử.
//
// Cùng quy ước với api/finance/{dashboard,week,same-period}: chi = Expense trừ
// Refund; trả gốc nợ (Transfer có source "debt") không phải chi tiêu nhưng tiền
// vẫn rời ví nên tách riêng; chuyển khoản khác không phải thu hay chi.
//
// Thuần hàm để hai màn hình không tự cộng theo hai kiểu — trước 24/12/2026 thẻ Ngày
// quên trừ hoàn tiền, nên lệch với thẻ so sánh đặt ngay cạnh.

export interface LedgerRow {
  type: string;
  amount: number;
  source?: string | null;
}

export interface LedgerTotals {
  count: number;
  /** Expense − Refund. Âm khi hoàn nhiều hơn chi. */
  spent: number;
  income: number;
  /** Trả gốc nợ. */
  principal: number;
  /** Chuyển khoản thường, không gồm trả gốc. */
  transfer: number;
}

export function ledgerTotals(rows: LedgerRow[]): LedgerTotals {
  const out: LedgerTotals = { count: rows.length, spent: 0, income: 0, principal: 0, transfer: 0 };
  for (const r of rows) {
    switch (r.type?.trim().toLowerCase()) {
      case "expense":
        out.spent += r.amount;
        break;
      case "refund":
        out.spent -= r.amount;
        break;
      case "income":
        out.income += r.amount;
        break;
      case "transfer":
        if (r.source === "debt") out.principal += r.amount;
        else out.transfer += r.amount;
        break;
    }
  }
  return out;
}

/** Gom theo ngày, ngày mới trước; trong ngày giữ thứ tự đầu vào. */
export function groupByDay<T extends LedgerRow & { date: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(r.date);
    if (list) list.push(r);
    else map.set(r.date, [r]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, list]) => ({ date, rows: list, totals: ledgerTotals(list) }));
}
