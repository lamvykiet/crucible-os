"use client";

import { useMemo } from "react";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import { Delta } from "@/components/charts/ChartCard";
import { pctChange } from "@/lib/viz";
import { chartMonths, cutOf, firstMonth, monthFigures, type LedgerRow, type MonthFigures, type Side } from "@/lib/explore";
import { shiftMonth } from "@/lib/budgets";
import type { BudgetLine } from "@/lib/useExplore";
import MonthBars, { FlowKeys, NumberTable, type BarPart } from "./MonthBars";
import { capital, type Words } from "./words";

/**
 * Hai thẻ đầu của Thu nhập và Chi tiêu: tổng tháng + mục tiêu/ngân sách, và 12 tháng.
 * MỘT khung cho cả hai tab, để đọc quen tab này là đọc được tab kia.
 */
export default function SideSummary({ side, rows, month, today, onMonth, budgets, words: w }: {
  side: Side; rows: LedgerRow[]; month: string; today: string; onMonth: (m: string) => void; budgets: BudgetLine[] | null | undefined; words: Words;
}) {
  const { t, money, full } = w;
  const inc = side === "in";
  const cut = cutOf(month, today);
  const before = shiftMonth(month, -1);
  const c = useMemo(() => monthFigures(rows, month), [rows, month]);
  const p = useMemo(() => monthFigures(rows, before, cut), [rows, before, cut]);
  const first = chartMonths(month, today)[0];
  const all = useMemo(() => Array.from({ length: 12 }, (_, i) => monthFigures(rows, shiftMonth(first, i))), [rows, first]);

  const val = (f: MonthFigures) => (inc ? f.income : f.spend);
  const now = val(c), was = val(p);
  const M = capital(w.month(month));
  const parts = inc
    ? [
        { tone: undefined, name: t("Salary & bonus", "Lương & thưởng"), of: (f: MonthFigures) => f.salary },
        { tone: "hatch" as const, name: t("Business & projects", "Kinh doanh, dự án"), of: (f: MonthFigures) => f.business },
        { tone: "soft" as const, name: t("Other", "Khác"), of: (f: MonthFigures) => f.other },
      ]
    : [
        { tone: undefined, name: t("Personal", "Cá nhân"), of: (f: MonthFigures) => f.own },
        { tone: "hatch" as const, name: t("Projects", "Dự án"), of: (f: MonthFigures) => f.project },
      ];
  const flow = inc ? ("in" as const) : ("out" as const);
  const live = parts.filter((x) => x.of(c) > 0);
  const extra = now > 0 ? Math.round(((now - c.salary) / now) * 100) : 0;

  const title =
    now === 0
      ? inc ? t(`No income recorded in ${M} yet`, `${M} chưa ghi khoản thu nào`) : t(`No spending recorded in ${M} yet`, `${M} chưa ghi khoản chi nào`)
      : inc
        ? extra > 0
          ? t(`${M} brought in ${money(now)}, ${extra}% from outside salary`, `${M} thu ${money(now)}, ${extra}% đến từ ngoài lương`)
          : t(`${M} brought in ${money(now)}, all of it salary`, `${M} thu ${money(now)}, tất cả là lương`)
        : c.project > 0
          ? t(`${M}: ${money(now)} spent, ${money(c.project)} of it on projects`, `${M} chi ${money(now)}, trong đó ${money(c.project)} là cho dự án`)
          : t(`${M}: ${money(now)} spent, all personal`, `${M} chi ${money(now)}, đều là chi cá nhân`);

  const plan = budgets?.reduce((a, b) => a + b.budget, 0) ?? 0;
  const used = budgets?.reduce((a, b) => a + b.actual, 0) ?? 0;
  const pc = plan > 0 ? Math.round((used / plan) * 100) : 0;
  // Trả gốc nằm trong ngân sách nhóm nợ nhưng không nằm trong con số chi tiêu lớn ở trên.
  const principal = inc ? 0 : rows.reduce((a, r) => (r.kind === "principal" && r.date.startsWith(month) && budgets?.some((b) => b.group === r.group) ? a + r.amount : a), 0);
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const tick = cut !== null && pc <= 100;

  const start = firstMonth(rows, side);
  const closed = all.filter((f) => f.month < today.slice(0, 7) && start && f.month >= start);
  const avg = closed.length ? closed.reduce((a, f) => a + val(f), 0) / closed.length : 0;
  const yearTitle = !closed.length
    ? t("Twelve months", "Mười hai tháng")
    : cut !== null
      ? t(`${cut} days in, ${now >= avg ? "already above" : "still below"} the ${money(avg)} monthly average`, `Mới ${cut} ngày, ${now >= avg ? "đã cao" : "còn thấp"} hơn mức trung bình ${money(avg)} mỗi tháng`)
      : t(`${now >= avg ? "Above" : "Below"} the ${money(avg)} monthly average`, `${now >= avg ? "Cao" : "Thấp"} hơn mức trung bình ${money(avg)} mỗi tháng`);

  return (
    <div className="fx-two">
      <GlassCard className="fx">
        <CardHead serif title={title} />
        <div className="fx-big">{full(now).replace(/\s*₫$/, "")} <small>₫</small></div>
        <div className="fx-line">
          <Delta pct={pctChange(now, was)} upIsGood={inc} />
          <span>{t(`against ${cut !== null ? "the same days of " : ""}${w.month(before)} (${money(was)})`, `so với ${cut !== null ? "cùng kỳ " : ""}${w.month(before)} (${money(was)})`)}</span>
        </div>
        {live.length > 1 && (
          <>
            <div className="fx-flow" aria-hidden>{live.map((x) => <i key={x.name} className={`fx-${flow} ${x.tone ?? ""}`} style={{ flex: `${x.of(c) / now} 0 0` }} />)}</div>
            <FlowKeys items={live.map((x) => ({ flow, tone: x.tone, name: x.name, value: money(x.of(c)) }))} />
          </>
        )}
        <div className="fx-goal">
          {!budgets ? (
            <p className="fx-sub">{budgets === null ? t("Could not read the plan for this month.", "Chưa đọc được ngân sách tháng này.") : t("Reading the plan…", "Đang đọc ngân sách…")}</p>
          ) : plan > 0 ? (
            <>
              <div className="r"><b>{inc ? t("Income target", "Mục tiêu thu") : t("Budget", "Ngân sách")}</b><span className={!inc && pc > 100 ? "fx-bad" : ""}>{t(`${pc}% of ${money(plan)}`, `${pc}% của ${money(plan)}`)}</span></div>
              <div className="fx-trk" role="img" aria-label={`${pc}%`}><i className={`fx-${flow}`} style={{ width: `${Math.max(0, Math.min(100, pc))}%` }} />{tick && <u style={{ left: `${(cut! / days) * 100}%` }} />}</div>
              <p className="fx-sub">
                {inc
                  ? used >= plan ? t(`${money(used - plan)} over target.`, `Vượt mục tiêu ${money(used - plan)}.`) : t(`${money(plan - used)} to go.`, `Còn thiếu ${money(plan - used)}.`)
                  : `${used > plan ? t(`${money(used - plan)} over`, `Vượt ${money(used - plan)}`) : t(`${money(plan - used)} left`, `Còn ${money(plan - used)}`)}${principal > 0 ? t(`, including ${money(principal)} loan principal.`, `, tính cả ${money(principal)} trả gốc nợ.`) : "."}`}
                {" "}{t("Only groups with an amount set count.", "Chỉ tính các nhóm đã đặt số.")}
                {tick && ` ${t(`Tick: day ${cut} of ${days}.`, `Vạch đứng: ngày ${cut}/${days}.`)}`}
              </p>
            </>
          ) : (
            <p className="fx-sub">{inc ? t("No income target set for this month.", "Tháng này chưa đặt mục tiêu thu.") : t("No budget set for this month.", "Tháng này chưa đặt ngân sách.")}</p>
          )}
        </div>
      </GlassCard>

      <GlassCard className="fx">
        <CardHead
          title={<span className="fx-h3">{yearTitle}</span>}
          subtitle={closed.length > 0 ? t(`Average of ${closed.length} finished months. Tap a month to open it.`, `Trung bình ${closed.length} tháng đã trọn. Bấm một tháng để xem.`) : t("Tap a month to open it.", "Bấm một tháng để xem.")}
        />
        <FlowKeys items={parts.map((x) => ({ flow, tone: x.tone, name: x.name }))} />
        <MonthBars
          months={all.map((f) => f.month)} selected={month} onSelect={onMonth} words={w} note={(i) => money(val(all[i]))}
          label={inc ? t("Income by source over 12 months", "Thu 12 tháng theo nguồn") : t("Spending over 12 months, personal and projects", "Chi 12 tháng, cá nhân và dự án")}
          stacks={[parts.map((x): BarPart => ({ name: x.name, flow, tone: x.tone, values: all.map(x.of) }))]}
        />
        <NumberTable words={w} head={[t("Month", "Tháng"), ...parts.map((x) => x.name), t("Total", "Tổng")]} rows={all.map((f) => [w.monthYear(f.month), ...parts.map((x) => money(x.of(f))), money(val(f))])} />
      </GlassCard>
    </div>
  );
}
