"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Receipt } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import PetalChart from "@/components/charts/PetalChart";
import ProgressRing from "@/components/charts/ProgressRing";
import { formatVND } from "@/lib/formatMoney";
import { groupIcon } from "@/lib/groupViz";
import { dm } from "@/lib/vizMoney";
import { en } from "@/lib/plural";
import { incomeSource, transactionsOf, type LedgerRow } from "@/lib/explore";
import type { BudgetLine } from "@/lib/useExplore";
import { lookStyle, OTHER_LOOK, Tile, type LookOf } from "./look";
import { shortName, type Words } from "./words";

export interface Draft { id: string; date: string | null; supplier: string | null; categoryGroup: string | null; totalAmount: number | null; createdAt: string }

/** Hoá đơn chờ duyệt. Hỏng thì ẩn thẻ; số bản nháp vẫn được báo ở "Việc cần xem". */
export function useDrafts(refreshKey: number) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/transaction/drafts", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => { if (j?.success) setDrafts(j.drafts ?? []); })
      .catch(() => {});
    return () => c.abort();
  }, [refreshKey]);
  return drafts;
}

export function DraftsCard({ drafts, words: w, look, onReview }: { drafts: Draft[]; words: Words; look: LookOf; onReview: () => void }) {
  const { t, label } = w;
  const blank = drafts.filter((d) => !d.totalAmount).length;
  return (
    <GlassCard className="fs-w5">
      <h2 className="fs-h">{t(`${en(drafts.length, "receipt")} waiting, not in the ledger yet`, `${drafts.length} hoá đơn chờ duyệt, chưa vào sổ`)}</h2>
      <ul className="fs-rows">
        {[...drafts].reverse().slice(0, 3).map((d) => {
          const l = d.categoryGroup ? look("group", d.categoryGroup) : { ...OTHER_LOOK, icon: Receipt };
          return (
            <li key={d.id}>
              <button type="button" className="fs-row tx" style={lookStyle(l)} onClick={onReview}>
                <Tile look={l} />
                <span className="a"><b>{d.supplier || t("Unknown merchant", "Chưa rõ nơi chi")}</b><span>{dm(d.date ?? d.createdAt)}{d.categoryGroup && `, ${t("suggested", "gợi ý")} ${label(d.categoryGroup)}`}</span></span>
                <span className="z"><b>{d.totalAmount ? formatVND(d.totalAmount) : t("No amount", "Chưa có số")}</b></span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="fs-sum">
        <span>{t("Not counted in spending yet", "Chưa tính vào chi tiêu")}{blank > 0 && t(`, ${blank} without an amount`, `, ${blank} chưa đọc được số tiền`)}</span>
        <b>{formatVND(drafts.reduce((a, d) => a + (d.totalAmount ?? 0), 0))}</b>
      </div>
      <button type="button" className="c-btn c-btn-primary fin-wide" onClick={onReview}>
        {drafts.length > 1 ? t(`Review all ${drafts.length} receipts`, `Duyệt cả ${drafts.length} hoá đơn`) : t("Review it", "Duyệt hoá đơn")}
      </button>
    </GlassCard>
  );
}

const MAX_PETALS = 8;
/** Nhanh hơn nhịp ngày bấy nhiêu mới gọi là quá nhịp, để không báo động vì một bữa ăn. */
const SLACK = 0.05;
/** Dùng vừa hết thì không còn nhịp để vượt: tiền trả góp trả một lần là xong tháng. */
const SPENT = 0.995;
const ahead = (f: number, pace: number | null) => pace !== null && f > pace + SLACK && f <= SPENT;

/** Ngân sách bằng cánh hoa: cánh mờ là hạn mức, phần đậm là đã dùng, cánh đỏ rượu là vượt. */
export function BudgetPetals({ rows, pace, month, words: w, look, onOpen, petalsOnly }: { rows: BudgetLine[]; pace: number | null; month: string; words: Words; look: LookOf; onOpen?: () => void; /** Tab Ngân sách: danh sách để sửa nằm ngay bên dưới nên chỉ vẽ hoa. */ petalsOnly?: boolean }) {
  const { t, money, label } = w;
  const set = rows.filter((r) => r.budget > 0).sort((a, b) => b.budget - a.budget).map((r) => ({ ...r, name: label(r.group), f: Math.max(0, r.actual) / r.budget, look: look("group", r.group) }));
  const shown = set.slice(0, MAX_PETALS);
  const over = set.filter((r) => r.f > 1).sort((a, b) => b.f - a.f);
  const fast = pace === null ? [] : set.filter((r) => ahead(r.f, pace));
  const title = !set.length ? t(`No budget set for ${w.month(month)}`, `Tháng ${Number(month.slice(5))} chưa có ngân sách`)
    : over.length === 1 ? t(`${shortName(over[0].name)} is ${money(over[0].actual - over[0].budget)} over budget`, `${shortName(over[0].name)} vượt ngân sách ${money(over[0].actual - over[0].budget)}`)
    : over.length ? t(`${over.length} of ${set.length} groups are over budget, ${shortName(over[0].name)} the most`, `${over.length}/${set.length} nhóm vượt ngân sách, nhiều nhất là ${shortName(over[0].name)}`)
    : fast.length ? t(`None over budget, ${fast.length} ahead of pace`, `Chưa nhóm nào vượt, ${fast.length} nhóm quá nhịp`)
    : t("Every group is within budget", "Mọi nhóm đều trong ngân sách");
  const edit = onOpen && <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11" onClick={onOpen}>{set.length ? t("Edit budget", "Sửa ngân sách") : t("Set a budget", "Đặt ngân sách")}</button>;
  return (
    <GlassCard className={`${petalsOnly ? "fs-w7" : "fs-w12"} fs-budget`}>
      <div className="fs-hd"><h2 className="fs-h">{title}</h2>{edit}</div>
      {!set.length ? <p className="fs-sub">{t("Set an amount per group and each one becomes a petal here.", "Đặt số tiền cho từng nhóm, mỗi nhóm sẽ thành một cánh hoa ở đây.")}</p> : (
        <>
          <div className={petalsOnly ? "fs-petals" : "fs-split even"}>
            <PetalChart
              rows={shown.map((r) => ({ key: r.group, name: r.name, spent: Math.max(0, r.actual), budget: r.budget, color: r.look.slot }))}
              label={(p) => p.name} money={money}
              ariaLabel={shown.map((r) => `${r.name} ${Math.round(r.f * 100)}%`).join(", ")}
            />
            {!petalsOnly && <ul className="fs-rows">
              {shown.map((r) => {
                const isOver = r.f > 1, isFast = ahead(r.f, pace);
                const word = isOver ? t(`${money(r.actual - r.budget)} over`, `Vượt ${money(r.actual - r.budget)}`) : isFast ? t("Ahead of pace", "Quá nhịp") : r.f > SPENT ? t("Used in full", "Vừa hết") : t(`${money(r.budget - r.actual)} left`, `Còn ${money(r.budget - r.actual)}`);
                return (
                  <li key={r.group}>
                    <div className="fs-row tx" style={lookStyle(r.look)}>
                      <Tile look={r.look} />
                      <span className="a"><b>{r.name}</b><span>{money(r.actual)} / {money(r.budget)}</span></span>
                      <span className="pr">
                        <ProgressRing fraction={r.f} pace={pace} tone={isOver ? "over" : isFast ? "warn" : "ok"} ariaLabel={`${r.name} ${Math.round(r.f * 100)}%`} />
                        <span><b>{Math.round(r.f * 100)}%</b><span className={isOver ? "b" : ""}>{word}</span></span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>}
          </div>
          <p className="fs-sub fs-gap">
            {t("The pale petal is the full budget.", "Cánh mờ là trọn ngân sách.")}
            {!petalsOnly && pace !== null && ` ${t("The mark on each small ring is today.", "Vạch trên vòng nhỏ là hôm nay.")}`}
            {set.length > MAX_PETALS && ` ${t(petalsOnly ? `${set.length - MAX_PETALS} more groups in the list below.` : `${set.length - MAX_PETALS} more groups in the Budget tab.`, petalsOnly ? `Còn ${set.length - MAX_PETALS} nhóm trong danh sách bên dưới.` : `Còn ${set.length - MAX_PETALS} nhóm ở tab Ngân sách.`)}`}
          </p>
        </>
      )}
    </GlassCard>
  );
}

const RECENT = 7;
/** Các khoản mới nhất của tháng, thu lẫn chi. */
export function RecentCard({ rows, month, words: w, lookIn, lookOut, action }: { rows: LedgerRow[]; month: string; words: Words; lookIn: LookOf; lookOut: LookOf; action?: ReactNode }) {
  const { t, full, keyName, label } = w;
  const list = useMemo(() => transactionsOf(rows.filter((r) => r.date.startsWith(month))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT), [rows, month]);
  if (!list.length) return null;
  return (
    <GlassCard className="fs-w12">
      <div className="fs-hd"><h2 className="fs-h">{t("Latest entries", "Giao dịch gần nhất")}</h2>{action}</div>
      <ul className="fs-rows">
        {list.map((r) => {
          const inc = r.kind === "income";
          const l = inc ? { ...lookIn("source", incomeSource(r)), icon: groupIcon(r.group) } : lookOut("group", r.group);
          return (
            <li key={r.id}>
              <div className="fs-row tx" style={lookStyle(l)}>
                <Tile look={l} />
                <span className="a"><b>{keyName(inc ? "in" : "out", "who", r.who)}</b><span>{[dm(r.date), label(r.sub || r.group), r.kind === "refund" && t("refund", "hoàn tiền"), r.kind === "principal" && t("loan principal", "trả gốc nợ")].filter(Boolean).join(", ")}</span></span>
                <span className="z"><b>{inc || r.kind === "refund" ? "+" : "−"}{full(Math.abs(r.amount))}</b><span>{w.accountName(r.account)}</span></span>
              </div>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}
