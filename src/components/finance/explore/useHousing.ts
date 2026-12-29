"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Car, Droplets, Motorbike, ReceiptText, Zap, type LucideIcon } from "lucide-react";
import { byMonth, byYear, firstBill, HOUSING_KINDS, kindOf, type BillSource, type HousingBill, type HousingKind, type HousingPeriod } from "@/lib/housing";
import type { Periods } from "@/lib/tracks";
import type { Look } from "./look";

interface LineItem { productName: string; quantity: number; unitPrice: number; totalPrice: number }
interface LastBill { day: number; supplier: string | null; categoryGroup: string; subGroup: string | null; items: LineItem[] }
interface Book { bills: HousingBill[]; latest: Partial<Record<BillSource, LastBill>> }
/** Nội dung mở sẵn cho hộp thoại thêm giao dịch. */
export interface BillDraft { date: string; supplier: string; type: "Expense"; categoryGroup: string; subGroup: string; amount: string; items: LineItem[] }

const LOOK: Record<HousingKind, [number, LucideIcon]> = {
  management: [2, Building2], car: [3, Car], moto: [6, Motorbike], water: [4, Droplets], electricity: [1, Zap], other: [5, ReceiptText],
};
export const housingLook = (k: string): Look => ({ slot: LOOK[k as HousingKind][0], shade: 100, icon: LOOK[k as HousingKind][1], letter: "" });
export const sourceOf = (k: string): BillSource => (k === "electricity" ? "electricity" : "building");

const plain = (m: Iterable<HousingPeriod>): Periods => new Map([...m].map((p) => [p.key, {
  key: p.key, total: p.total, count: p.has.length, amount: p.amount as Record<string, number>, counts: {}, qty: p.qty as Record<string, number>,
}]));

/** Phiếu nhà ở đã tách theo từng khoản. `null` = đang tải, `"err"` = đọc hỏng. */
export function useHousing(refreshKey: number) {
  const [res, setRes] = useState<Book | "err" | null>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/housing", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setRes(j?.success ? (j.data as Book) : "err"))
      .catch(() => { if (!c.signal.aborted) setRes("err"); });
    return () => c.abort();
  }, [refreshKey]);

  return useMemo(() => {
    if (!res || res === "err") return res;
    const raw = byMonth(res.bills), first = firstBill(res.bills);
    /** Phiếu loại `s` gần nhất trước tháng `m` hết bao nhiêu: để vẽ khung của phiếu còn thiếu. */
    const lastCost = (s: BillSource, m: string, only: string | null) => {
      const key = [...raw.keys()].filter((k) => k < m && raw.get(k)!.has.includes(s)).sort().pop();
      return key ? HOUSING_KINDS.filter((k) => k !== "other" && sourceOf(k) === s && (!only || k === only)).reduce((a, k) => a + (raw.get(key)!.amount[k] ?? 0), 0) : 0;
    };
    const draft = (s: BillSource, m: string, power: string): BillDraft | null => {
      const last = res.latest[s];
      if (!last) return null;
      // Số nước và số điện mỗi tháng một khác: để trống, đừng chép số cũ thành số thật.
      const items = last.items.map((l) => (["water", "electricity"].includes(kindOf(l.productName) ?? "") ? { ...l, productName: s === "electricity" ? power : l.productName, quantity: 1, unitPrice: 0, totalPrice: 0 } : l));
      const sum = items.reduce((a, l) => a + l.totalPrice, 0);
      return { date: `${m}-${String(Math.min(last.day, 28)).padStart(2, "0")}`, supplier: last.supplier ?? "", type: "Expense", categoryGroup: last.categoryGroup, subGroup: last.subGroup ?? "", amount: sum ? String(sum) : "", items };
    };
    return { raw, first, yearly: byYear(raw), months: plain(raw.values()), years: plain(byYear(raw)), lastCost, draft };
  }, [res]);
}
export type Housing = Exclude<ReturnType<typeof useHousing>, "err" | null>;
