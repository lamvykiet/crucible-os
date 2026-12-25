"use client";

import { useMemo, type CSSProperties } from "react";
import { Banknote, Briefcase, CircleHelp, FolderKanban, LayoutGrid, TrendingUp, User, type LucideIcon } from "lucide-react";
import { groupIcon } from "@/lib/groupViz";
import { dimKey, incomeSource, PROJECT_PREFIX, type Dim, type IncomeSource, type LedgerRow, type Side } from "@/lib/explore";

/**
 * Màu và ký hiệu của từng mục, dùng chung cho MỌI biểu đồ thu chi: màu đi theo mục,
 * không theo thứ hạng của tháng, nên đổi tháng hay đổi kiểu xem thì "Mua sắm" vẫn
 * một màu. Nhóm: xếp theo tổng cả sổ, năm nhóm đầu nhận màu riêng, còn lại màu "Khác".
 * Nhóm phụ, nơi chi: màu của nhóm chứa nó, đậm nhạt theo tổng cả sổ; ký hiệu là chữ
 * cái đầu vì đó là tên người dùng tự đặt.
 */
export interface Look { slot: number; shade: number; icon: LucideIcon | null; letter: string }

const SHADES = [100, 74, 54, 40, 30];
const NAMED = [4, 1, 3, 6, 2];
const OTHER = 5;
export const OTHER_LOOK: Look = { slot: OTHER, shade: 100, icon: LayoutGrid, letter: "" };
const SOURCE: Record<IncomeSource, Look> = {
  salary: { slot: 2, shade: 100, icon: Banknote, letter: "" },
  business: { slot: 1, shade: 100, icon: Briefcase, letter: "" },
  other: { slot: 4, shade: 100, icon: TrendingUp, letter: "" },
};
const SIZES = ["XS", "S", "M", "L", "XL"];
const DAYS_VI = ["2", "3", "4", "5", "6", "7", "CN"];
const DAYS_EN = ["M", "T", "W", "T", "F", "S", "S"];
const letterOf = (s: string) => (s.trim()[0] ?? "").toUpperCase();

export function buildLooks(rows: LedgerRow[], side: Side) {
  const mine = rows.filter((r) => (side === "in" ? r.kind === "income" : r.kind === "expense" || r.kind === "refund"));
  const totals = (dim: Dim) => {
    const m = new Map<string, number>();
    for (const r of mine) m.set(dimKey(dim, r), (m.get(dimKey(dim, r)) ?? 0) + r.amount);
    return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  };
  const groups = new Map<string, Look>();
  totals("group").filter((k) => k !== "Other").forEach((k, i) => {
    const project = k.startsWith(PROJECT_PREFIX);
    groups.set(k, { slot: side === "in" ? OTHER : NAMED[i] ?? OTHER, shade: 100, icon: project ? FolderKanban : groupIcon(k), letter: "" });
  });
  const parentSlot = (r: LedgerRow) => (side === "in" ? SOURCE[incomeSource(r)].slot : groups.get(dimKey("group", r))?.slot ?? OTHER);
  const children = (dim: Dim) => {
    const bySlot = new Map<string, Map<number, number>>();
    for (const r of mine) {
      const m = bySlot.get(dimKey(dim, r)) ?? new Map<number, number>();
      m.set(parentSlot(r), (m.get(parentSlot(r)) ?? 0) + Math.abs(r.amount));
      bySlot.set(dimKey(dim, r), m);
    }
    const used = new Map<number, number>();
    const out = new Map<string, Look>();
    for (const k of totals(dim)) {
      const slot = [...bySlot.get(k)!].sort((a, b) => b[1] - a[1])[0][0];
      const i = used.get(slot) ?? 0;
      used.set(slot, i + 1);
      out.set(k, { slot, shade: SHADES[Math.min(i, SHADES.length - 1)], icon: k ? null : CircleHelp, letter: letterOf(k) });
    }
    return out;
  };
  return { groups, sub: children("sub"), who: children("who"), accounts: totals("account") };
}

export function useLook(rows: LedgerRow[], side: Side, accounts: Record<string, string>, vi: boolean) {
  const built = useMemo(() => buildLooks(rows, side), [rows, side]);
  return useMemo(() => (dim: Dim, key: string): Look => {
    switch (dim) {
      case "group": return built.groups.get(key) ?? { ...OTHER_LOOK, icon: key === "Other" ? LayoutGrid : groupIcon(key) };
      case "source": return SOURCE[key as IncomeSource] ?? OTHER_LOOK;
      case "sub": return built.sub.get(key) ?? OTHER_LOOK;
      case "who": return built.who.get(key) ?? OTHER_LOOK;
      case "scope": return key === "project" ? { slot: 2, shade: 100, icon: FolderKanban, letter: "" } : { slot: 1, shade: 100, icon: User, letter: "" };
      case "account": {
        const i = built.accounts.filter(Boolean).indexOf(key);
        return key ? { slot: [2, 1, 3, 4, 6][i] ?? OTHER, shade: 100, icon: null, letter: letterOf(accounts[key] ?? "?") } : { ...OTHER_LOOK, icon: CircleHelp };
      }
      case "dow": return { slot: 2, shade: Number(key) > 4 ? 100 : 54, icon: null, letter: (vi ? DAYS_VI : DAYS_EN)[Number(key)] };
      case "size": return { slot: 3, shade: [30, 40, 54, 74, 100][Number(key)], icon: null, letter: SIZES[Number(key)] };
    }
  }, [built, accounts, vi]);
}
export type LookOf = ReturnType<typeof useLook>;

/** Màu tô của một mục. */
export const paint = (l: Pick<Look, "slot" | "shade">) =>
  l.shade === 100 ? `var(--rg-${l.slot})` : `color-mix(in srgb, var(--rg-${l.slot}) ${l.shade}%, var(--fs-mix))`;
/** Mảng nhạt dưới 60% thì chữ trên đó là mực, không phải trắng. */
export const inkOn = (l: Look) => (l.shade < 60 ? "var(--ink)" : "var(--ri-1)");
export const lookStyle = (l: Look) => ({ "--c": paint(l), "--ic": inkOn(l) }) as CSSProperties;

export function Mark({ look }: { look: Look }) {
  const Icon = look.icon;
  return Icon ? <Icon aria-hidden /> : <b aria-hidden>{look.letter}</b>;
}
export function Tile({ look }: { look: Look }) {
  return <span className="fs-tile" style={lookStyle(look)}><Mark look={look} /></span>;
}
