"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { useDashboardDue } from "@/lib/useDashboardDue";
import { compactMoney, formatVND } from "@/lib/formatMoney";
import { dm } from "@/lib/dayNav";
import { buildAttention, type AttentionGo, type AttentionItem } from "@/lib/financeAttention";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";

/**
 * Nửa dưới của Tổng quan ở chế độ GỌN: khối đặc Chi tiêu tháng (truyền vào) ·
 * Cần xem · Ngân sách bằng thanh ngang · Đang đứng ở đâu.
 *
 * Thứ tự là trạng thái → việc phải làm → bối cảnh. Mọi biểu đồ còn lại nằm ở
 * chế độ Đầy đủ; ở đây không lặp lại số nào đã có trong hai thẻ Ngày và Tuần.
 */

interface BudgetRow { group: string; budget: number; actual: number }

export interface BriefProps {
  hero: ReactNode;
  month: string;
  isCurrentMonth: boolean;
  /** Phần tháng đã trôi qua, 0–1. `null` khi tháng đã trọn. */
  pace: number | null;
  budgets: BudgetRow[];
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
  onFull: () => void;
}

const MAX_ATTENTION = 5;
const MAX_BARS = 6;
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
    <>
      <div className="fin brief">
        {p.hero}
        <AttentionCard
          items={items}
          loading={p.isCurrentMonth && dueLoading}
          unknown={[...(p.isCurrentMonth ? dueUnknown : []), ...(p.gapsFailed ? [t("receipts waiting for review", "hoá đơn chờ duyệt")] : [])]}
          hasBudget={p.budgets.some((b) => b.budget > 0)}
          onRetry={() => { retry(); if (p.gapsFailed) p.onRetry(); }}
          onGo={run}
        />
        <BudgetBars rows={p.budgets} pace={p.pace} month={p.month} label={(g) => label(g) || g} money={money} onOpen={() => p.onNavigate?.("budget")} />
        <StandingCard
          refreshKey={p.refreshKey}
          next={[...dueRows].filter((r) => r.days >= 0).sort((a, b) => a.days - b.days)[0] ?? null}
          nextState={dueLoading ? "loading" : dueUnknown.length ? "partial" : "ok"}
          onNavigate={p.onNavigate}
        />
      </div>
      <div className="fin-more">
        <button type="button" className="c-btn c-btn-secondary min-h-11" onClick={p.onFull}>
          {t("Open the full view", "Mở bản đầy đủ")}
          <ArrowRight size={16} aria-hidden />
        </button>
        <p className="fin-note">{t("Trends, spending groups, comparisons, debt ratios", "Xu hướng, nhóm chi, so sánh các kỳ, tỷ lệ nợ")}</p>
      </div>
    </>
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

function BudgetBars({
  rows,
  pace,
  month,
  label,
  money,
  onOpen,
}: {
  rows: BudgetRow[];
  pace: number | null;
  month: string;
  label: (g: string) => string;
  money: (n: number) => string;
  onOpen: () => void;
}) {
  const { t } = useLanguage();
  const mNo = Number(month.slice(5, 7));
  const set = rows.filter((r) => r.budget > 0).map((r) => ({ ...r, f: r.actual / r.budget }));
  const sorted = [...set].sort((a, b) => b.f - a.f);
  const shown = sorted.slice(0, MAX_BARS);
  const rest = sorted.length - shown.length;
  const over = set.filter((r) => r.f > 1).length;
  const fast = pace === null ? 0 : set.filter((r) => r.f <= 1 && r.f > pace).length;

  const title =
    set.length === 0
      ? t(`No budget set for month ${mNo}`, `Tháng ${mNo} chưa có ngân sách`)
      : over > 0
        ? t(`${over} of ${set.length} groups are over budget`, `${over}/${set.length} nhóm đã vượt ngân sách`)
        : fast > 0
          ? t(`${fast} group${fast > 1 ? "s are" : " is"} ahead of pace`, `${fast} nhóm đang quá nhịp`)
          : t(`All ${set.length} groups are within budget`, `Cả ${set.length} nhóm trong ngân sách`);

  return (
    <GlassCard className="fin-bb">
      <CardHead
        serif
        title={title}
        wrap
        actions={
          <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11 md:min-h-9" onClick={onOpen}>
            {set.length ? t("Edit budget", "Sửa ngân sách") : t("Set a budget", "Đặt ngân sách")}
          </button>
        }
      />
      {set.length === 0 ? (
        <p className="fin-note">{t("Set an amount per group and each one gets a bar here.", "Đặt số tiền cho từng nhóm, mỗi nhóm sẽ có một thanh ở đây.")}</p>
      ) : (
        <>
          <ul className="fin-bars">
            {shown.map((r) => {
              const pc = Math.round(r.f * 100);
              const isOver = r.f > 1;
              const left = r.budget - r.actual;
              return (
                <li key={r.group}>
                  <div className="tx">
                    <span className="nm">{label(r.group)}</span>
                    <span className={`st ${isOver ? "bad" : ""}`}>
                      {isOver ? `▲ ${t("over", "vượt")} ${money(-left)}` : t(`${money(left)} left`, `còn ${money(left)}`)}
                    </span>
                  </div>
                  <div className="bar" role="img" aria-label={t(`${label(r.group)}: ${pc}% of budget`, `${label(r.group)}: ${pc}% ngân sách`)}>
                    <i className={isOver ? "over" : ""} style={{ width: `${Math.min(100, pc)}%` }} />
                    {pace !== null && <u style={{ left: `${pace * 100}%` }} />}
                  </div>
                  <div className="am">{money(r.actual)} / {money(r.budget)} · {pc}%</div>
                </li>
              );
            })}
          </ul>
          <p className="fin-note">
            {pace !== null && t("The tick is how much of the month has passed.", "Vạch đứng là phần tháng đã trôi qua.")}
            {rest > 0 && ` ${t(`${rest} more group${rest > 1 ? "s" : ""} in Budget.`, `Còn ${rest} nhóm ở tab Ngân sách.`)}`}
          </p>
        </>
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
