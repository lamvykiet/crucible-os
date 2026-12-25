"use client";

import { useMemo } from "react";
import { chartMonths, cutOf, firstMonth, monthFigures, type LedgerRow } from "@/lib/explore";
import NumberTable from "./NumberTable";
import type { Words } from "./words";

/** Bảng 12 tháng: thu, chi tiêu, trả gốc, còn lại; kèm số tháng thu đủ bù mọi khoản ra. */
export default function TwelveMonths({ rows, month, today, words: w }: { rows: LedgerRow[]; month: string; today: string; words: Words }) {
  const { t, money } = w;
  const all = useMemo(() => {
    const start = [firstMonth(rows, "in"), firstMonth(rows, "out")].filter((m) => m !== null).sort()[0];
    return chartMonths(month, today).filter((m) => start && m >= start).map((m) => monthFigures(rows, m));
  }, [rows, month, today]);
  // Tháng đang chạy chưa trọn thì chưa kết luận được.
  const closed = all.filter((f) => cutOf(f.month, today) === null);
  const won = closed.filter((f) => f.left >= 0).length;
  if (!all.length) return null;
  return (
    <>
      <NumberTable
        words={w} title={t("12 months of income, spending and what was left", "Bảng 12 tháng: thu, chi, còn lại")}
        head={[t("Month", "Tháng"), t("Income", "Thu"), t("Spending", "Chi tiêu"), t("Principal", "Trả gốc"), t("Left", "Còn lại")]}
        rows={[...all].reverse().map((f) => [w.monthYear(f.month), money(f.income), money(f.spend), money(f.principal), money(f.left)])}
      />
      {closed.length > 0 && <p className="fs-sub">{t(`Income covered everything in ${won} of ${closed.length} finished months.`, `${won}/${closed.length} tháng đã trọn thu đủ bù mọi khoản ra.`)}</p>}
    </>
  );
}
