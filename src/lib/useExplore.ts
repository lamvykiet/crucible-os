"use client";

import { useEffect, useState } from "react";
import type { LedgerRow } from "@/lib/explore";

export interface ExploreBook {
  rows: LedgerRow[];
  /** id tài khoản → tên hiện, gồm cả tài khoản đã đóng. */
  accounts: Record<string, string>;
}

/**
 * Sổ thu chi rút gọn cho ba tab Tổng quan, Thu nhập, Chi tiêu. Tải một lần, đổi tháng
 * không tải lại. Ghi thêm một khoản (`refreshKey` đổi) thì tải ngầm, số cũ vẫn hiện.
 */
export function useExplore(refreshKey: number) {
  const [state, setState] = useState<{ book: ExploreBook | null; failed: boolean }>({ book: null, failed: false });
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/explore", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setState(j?.success ? { book: j.data as ExploreBook, failed: false } : { book: null, failed: true }))
      .catch(() => { if (!c.signal.aborted) setState({ book: null, failed: true }); });
    return () => c.abort();
  }, [refreshKey]);
  return state;
}

export interface BudgetLine { group: string; budget: number; actual: number }

/** Ngân sách chi hoặc mục tiêu thu của một tháng; chỉ các nhóm ĐÃ đặt số. `undefined` = đang tải, `null` = đọc hỏng. */
export function useMonthBudget(kind: "expense" | "income", month: string, refreshKey: number): BudgetLine[] | null | undefined {
  const key = `${kind}|${month}|${refreshKey}`;
  const [res, setRes] = useState<{ key: string; rows: BudgetLine[] | null } | null>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/finance/budgets?period=${month}&kind=${kind}`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setRes({ key, rows: j?.success ? (j.data.rows as BudgetLine[]).filter((r) => r.budget > 0) : null }))
      .catch(() => { if (!c.signal.aborted) setRes({ key, rows: null }); });
    return () => c.abort();
  }, [key, kind, month]);
  return res?.key === key ? res.rows : undefined;
}
