"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useQuickActions } from "@/components/QuickActions";

/**
 * "Việc đang chờ" cho thẻ ngữ cảnh (đáy sidebar / banner điện thoại), chuông và
 * bảng lệnh. Ưu tiên: hoá đơn chờ duyệt > thẻ ôn đến hạn > nợ ≤ 3 ngày (hoặc
 * quá hạn) > xong. SỐ THẬT, đọc từ API đang có, GET-only:
 *
 *   hoá đơn  `/api/drive/pending-count` (do `QuickActionsProvider` giữ: `pending`)
 *   thẻ ôn   `/api/learning/flashcards?limit=1` → `dueCount` (thẻ `dueDate <= now`)
 *   nợ       `/api/finance/debts` → `debtsList`: kỳ tiếp theo (`nextPeriod`) hoặc `dueDate`
 *
 * Mỗi nguồn có cờ `ready`: đang tải hay lỗi thì KHÔNG khẳng định gì — không hiện
 * thẻ, và không bao giờ nói "đã xong việc" khi còn nguồn chưa biết. Cache ở cấp
 * module (một lượt tải cho mọi nơi dùng), tải lại khi `QuickActions.version` đổi
 * (sau khi ghi/duyệt xong một giao dịch).
 */

export interface DebtDue {
  name: string;
  amount: number;
  /** YYYY-MM-DD */
  dueDate: string;
  /** Số ngày tới hạn; âm = quá hạn. */
  days: number;
}

interface Store {
  cardsReady: boolean;
  cards: number;
  debtsReady: boolean;
  debt: DebtDue | null;
}

const EMPTY: Store = { cardsReady: false, cards: 0, debtsReady: false, debt: null };
let store: Store = EMPTY;
let fetchedFor = -1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getStore = () => store;
const getServer = () => EMPTY;

/** Quá hạn tới bao nhiêu ngày thì còn coi là việc cần làm (xa hơn: dữ liệu cũ, không nhắc). */
const OVERDUE_LIMIT = 30;
const SOON = 3;

const parseLocalDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

interface DebtRow {
  name: string;
  remaining: number;
  monthlyPayment: number;
  dueDate: string;
  nextPeriod: { dueDate: string; payment: number } | null;
}

/** Khoản nợ gần hạn nhất (quá hạn ≤ 30 ngày hoặc còn ≤ 3 ngày), `null` nếu không có. */
export function pickDebtDue(rows: DebtRow[], now = new Date()): DebtDue | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let best: DebtDue | null = null;
  for (const r of rows) {
    if (!(r.remaining > 0)) continue;
    const due = r.nextPeriod?.dueDate ?? (r.dueDate && r.dueDate !== "N/A" ? r.dueDate : null);
    if (!due) continue;
    const days = Math.round((parseLocalDate(due).getTime() - today) / 86_400_000);
    if (days > SOON || days < -OVERDUE_LIMIT) continue;
    if (!best || days < best.days) {
      best = { name: r.name, amount: r.nextPeriod?.payment ?? r.monthlyPayment, dueDate: due, days };
    }
  }
  return best;
}

function load() {
  fetch("/api/learning/flashcards?limit=1")
    .then((r) => r.json())
    .then((j) => {
      store = j?.success ? { ...store, cardsReady: true, cards: Number(j.dueCount) || 0 } : { ...store, cardsReady: false };
      emit();
    })
    .catch(() => {
      store = { ...store, cardsReady: false };
      emit();
    });
  fetch("/api/finance/debts")
    .then((r) => r.json())
    .then((j) => {
      store =
        j?.success && Array.isArray(j.data?.debtsList)
          ? { ...store, debtsReady: true, debt: pickDebtDue(j.data.debtsList as DebtRow[]) }
          : { ...store, debtsReady: false };
      emit();
    })
    .catch(() => {
      store = { ...store, debtsReady: false };
      emit();
    });
}

/** Tải lại hàng việc mà không dựng lại trang, vd. sau khi tất toán hay xoá một khoản nợ. */
export const refreshWorkQueue = () => load();

export type WorkKind = "bill" | "cards" | "debt" | "done";
export interface Work {
  kind: WorkKind;
  /** Hoá đơn / thẻ: số lượng. Nợ, xong: 0. */
  count: number;
  debt: DebtDue | null;
}

export interface WorkQueue {
  /** Thẻ ngữ cảnh theo thứ tự ưu tiên; `null` = chưa đủ dữ liệu để khẳng định (không hiện thẻ). */
  top: Work | null;
  pending: number;
  cards: number;
  debt: DebtDue | null;
}

export function useWorkQueue(): WorkQueue {
  const { version, pending, pendingReady } = useQuickActions();
  const s = useSyncExternalStore(subscribe, getStore, getServer);

  useEffect(() => {
    if (fetchedFor === version) return;
    fetchedFor = version;
    load();
  }, [version]);

  let top: Work | null = null;
  if (pendingReady) {
    if (pending > 0) top = { kind: "bill", count: pending, debt: null };
    else if (s.cardsReady) {
      if (s.cards > 0) top = { kind: "cards", count: s.cards, debt: null };
      else if (s.debtsReady) top = s.debt ? { kind: "debt", count: 0, debt: s.debt } : { kind: "done", count: 0, debt: null };
    }
  }
  return { top, pending: pendingReady ? pending : 0, cards: s.cardsReady ? s.cards : 0, debt: s.debtsReady ? s.debt : null };
}
