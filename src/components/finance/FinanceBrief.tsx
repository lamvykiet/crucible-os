"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { useDashboardDue } from "@/lib/useDashboardDue";
import { compactMoney, formatVND } from "@/lib/formatMoney";
import { dm } from "@/lib/dayNav";
import { budgetMood } from "@/lib/budgets";
import { buildAttention, type AttentionGo, type AttentionItem } from "@/lib/financeAttention";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";

/**
 * Cuối Tổng quan, ở cả hai chế độ: Việc cần xem · Tài sản ròng. Ngân sách nằm ở `explore/overviewCards.tsx`.
 */

interface BudgetRow { group: string; budget: number; actual: number }

export interface BriefProps {
  month: string;
  isCurrentMonth: boolean;
  budgets: BudgetRow[];
  /** Phần tháng đã qua; `null` = tháng cũ hoặc ngày cuối. */
  pace: number | null;
  daysLeft: number;
  debtRatio: number | null;
  drafts: number;
  /** Không đọc được số bản nháp / khoản thiếu dữ liệu. */
  gapsFailed: boolean;
  onRetry: () => void;
  blankDays: number[];
  missingSubGroup: number;
  refreshKey: number;
  onNavigate?: (tab: string) => void;
  onReview: () => void;
  onIncomplete: () => void;
  onAdd: (date: string) => void;
}

const MAX_ATTENTION = 5;
const TONE_ICON = { bad: CircleAlert, warn: TriangleAlert, note: Info } as const;

export default function FinanceBrief(p: BriefProps) {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const money = (n: number) => compactMoney(n, vi);
  const { label } = useCategories("Expense");
  const { snapshot, retry } = useDashboardDue();

  const dueRows = useMemo(() => [...snapshot.debts.rows, ...snapshot.cards.rows], [snapshot]);
  const dueLoading = snapshot.debts.state === "loading" || snapshot.cards.state === "loading";
  // "Không có gì đến hạn" chỉ được nói khi đã đọc ĐỦ cả hai nguồn.
  const dueUnknown = [
    snapshot.debts.state !== "complete" && snapshot.debts.state !== "loading" && t("loan schedule", "lịch nợ"),
    // Thẻ chưa đặt ngày đến hạn không phải lỗi đọc: nó thành một việc trong danh sách.
    snapshot.cards.state !== "complete" && snapshot.cards.state !== "loading" && !snapshot.cards.missingDay && t("card dates", "hạn thẻ"),
  ].filter(Boolean) as string[];

  const items = buildAttention(
    {
      isCurrentMonth: p.isCurrentMonth,
      month: p.month,
      due: dueRows,
      over: p.budgets.map((b) => ({ name: label(b.group) || b.group, spent: b.actual, budget: b.budget })),
      near: p.budgets.filter((b) => budgetMood(b.group, b.budget, b.actual, p.pace) === "near").map((b) => ({ name: label(b.group) || b.group, spent: b.actual, budget: b.budget })),
      daysLeft: p.daysLeft,
      debtRatio: p.debtRatio,
      drafts: p.drafts,
      blankDays: p.blankDays,
      missingSubGroup: p.missingSubGroup,
      cardWithoutDay: !!snapshot.cards.missingDay,
    },
    t,
    money
  );

  const run = (go: AttentionGo) => {
    if ("tab" in go) p.onNavigate?.(go.tab);
    else if ("addOn" in go) p.onAdd(go.addOn);
    else if (go.open === "review") p.onReview();
    else p.onIncomplete();
  };

  return (
    <div className="fin brief">
      <AttentionCard
        items={items}
        loading={p.isCurrentMonth && dueLoading}
        unknown={[...(p.isCurrentMonth ? dueUnknown : []), ...(p.gapsFailed ? [t("receipts waiting for review", "hoá đơn chờ duyệt")] : [])]}
        hasBudget={p.budgets.some((b) => b.budget > 0)}
        onRetry={() => { retry(); if (p.gapsFailed) p.onRetry(); }}
        onGo={run}
      />
      <StandingCard
        refreshKey={p.refreshKey}
        next={[...dueRows].filter((r) => r.days >= 0).sort((a, b) => a.days - b.days)[0] ?? null}
        nextState={dueLoading ? "loading" : dueUnknown.length ? "partial" : "ok"}
        onNavigate={p.onNavigate}
      />
    </div>
  );
}

function AttentionCard({
  items,
  loading,
  unknown,
  hasBudget,
  onRetry,
  onGo,
}: {
  items: AttentionItem[];
  loading: boolean;
  unknown: string[];
  hasBudget: boolean;
  onRetry: () => void;
  onGo: (go: AttentionGo) => void;
}) {
  const { t } = useLanguage();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, MAX_ATTENTION);
  const more = items.length - shown.length;
  const n = items.length;
  const title =
    n > 0
      ? t(`${n} thing${n > 1 ? "s" : ""} to look at`, `${n} việc cần xem`)
      : loading
        ? t("Checking what is due…", "Đang kiểm tra hạn trả…")
        : unknown.length
          ? t("Not everything could be checked", "Chưa kiểm tra được hết")
          : t("Nothing needs you right now", "Lúc này không có gì cần xử lý");

  return (
    <GlassCard className="fin-attn">
      <CardHead serif title={title} />
      {shown.length > 0 && (
        <ul className="ov-list">
          {shown.map((it) => {
            const Icon = TONE_ICON[it.tone];
            return (
              <li key={it.key}>
                <button type="button" className="ov-li fin-at" onClick={() => onGo(it.go)}>
                  <Icon size={20} className={`ic ${it.tone}`} aria-hidden />
                  <span className="g">
                    <span className="p">{it.title}</span>
                    <span className="s">{it.detail}</span>
                  </span>
                  <span className="go">{it.action}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {n === 0 && !loading && unknown.length === 0 && (
        <p className="fin-ok">
          <CheckCircle2 size={18} aria-hidden />
          {hasBudget
            ? t("Budgets are holding and nothing is due in the next 7 days.", "Ngân sách trong hạn mức, 7 ngày tới không có khoản đến hạn.")
            : t("Nothing is due in the next 7 days. No budget is set, so overspending is not checked.", "7 ngày tới không có khoản đến hạn. Chưa đặt ngân sách nên chưa soi được chi vượt.")}
        </p>
      )}
      {more > 0 && (
        <button type="button" className="fin-link min-h-11 self-start text-left" onClick={() => setAll(true)}>
          {t(`Show ${more} more`, `Xem thêm ${more} việc`)}
        </button>
      )}
      {unknown.length > 0 && (
        <p className="fin-note" role="status">
          {t(`Could not read all of: ${unknown.join(", ")}.`, `Chưa đọc đủ: ${unknown.join(", ")}.`)}{" "}
          <button type="button" className="fin-link" onClick={onRetry}>{t("Try again", "Thử lại")}</button>
        </p>
      )}
    </GlassCard>
  );
}

interface Snap { month: string; debts: number; cash: number; netWorth: number }

function StandingCard({
  refreshKey,
  next,
  nextState,
  onNavigate,
}: {
  refreshKey: number;
  next: { name: string; date: string; days: number; amount: number; card: boolean } | null;
  nextState: "loading" | "partial" | "ok";
  onNavigate?: (tab: string) => void;
}) {
  const { t, language } = useLanguage();
  const money = (n: number) => compactMoney(n, language === "vi").replace("-", "−");
  const [res, setRes] = useState<{ key: number; snaps: Snap[] | null } | null>(null);

  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/networth?months=2", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setRes({ key: refreshKey, snaps: j?.success ? (j.data.snapshots as Snap[]) : null }))
      .catch(() => { if (!c.signal.aborted) setRes({ key: refreshKey, snaps: null }); });
    return () => c.abort();
  }, [refreshKey]);

  const last = res?.snaps?.at(-1) ?? null;
  const prev = res?.snaps && res.snaps.length > 1 ? res.snaps[res.snaps.length - 2] : null;
  const diff = last && prev ? last.netWorth - prev.netWorth : null;

  const row = (k: string, name: string, value: ReactNode, tab: string, sub?: ReactNode) => (
    <li key={k}>
      <button type="button" className="ov-li" onClick={() => onNavigate?.(tab)}>
        <span className="g">
          <span className="p">{name}</span>
          {sub && <span className="s">{sub}</span>}
        </span>
        <span className="r">{value}</span>
      </button>
    </li>
  );

  return (
    <GlassCard className="fin-stand">
      <CardHead
        serif
        title={
          last
            ? t(`Net worth ${money(last.netWorth)}`, `Tài sản ròng ${money(last.netWorth)}`)
            : t("Where you stand", "Đang đứng ở đâu")
        }
        subtitle={
          !res
            ? t("Loading…", "Đang tải…")
            : !res.snaps
              ? t("Could not load net worth", "Chưa đọc được tài sản ròng")
              : diff !== null
                ? t(`${diff >= 0 ? "Up" : "Down"} ${money(Math.abs(diff))} on last month`, `${diff >= 0 ? "Tăng" : "Giảm"} ${money(Math.abs(diff))} so với tháng trước`)
                : undefined
        }
      />
      <ul className="ov-list">
        {last && row("cash", t("Cash in accounts", "Tiền ở tài khoản"), money(last.cash), "accounts")}
        {last && row("debt", t("Total debt", "Tổng nợ"), money(last.debts), "debts")}
        {next
          ? row(
              "next",
              t("Next payment", "Kỳ trả gần nhất"),
              formatVND(next.amount),
              next.card ? "accounts" : "debts",
              `${next.name} · ${dm(next.date)} · ${next.days === 0 ? t("today", "hôm nay") : t(`in ${next.days} days`, `còn ${next.days} ngày`)}`
            )
          : row(
              "next",
              t("Next payment", "Kỳ trả gần nhất"),
              "–",
              "debts",
              nextState === "loading"
                ? t("Loading…", "Đang tải…")
                : nextState === "partial"
                  ? t("Could not read every source", "Chưa đọc đủ nguồn")
                  : t("Nothing in the next 30 days", "30 ngày tới không có kỳ nào")
            )}
      </ul>
    </GlassCard>
  );
}
