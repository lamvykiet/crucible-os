"use client";

import { useMemo } from "react";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import { Delta } from "@/components/charts/ChartCard";
import { pctChange } from "@/lib/viz";
import { chartMonths, cutOf, firstMonth, monthFigures, type LedgerRow } from "@/lib/explore";
import { shiftMonth } from "@/lib/budgets";
import MonthBars, { FlowKeys, NumberTable } from "./MonthBars";
import { capital, type Words } from "./words";

/** Khối đầu Tổng quan: Thu − Chi tiêu − Trả gốc nợ = Còn lại. */
export default function MoneyEquation({ rows, month, today, words: w }: { rows: LedgerRow[]; month: string; today: string; words: Words }) {
  const { t, money, full } = w;
  const cut = cutOf(month, today);
  const before = shiftMonth(month, -1);
  const c = useMemo(() => monthFigures(rows, month), [rows, month]);
  const p = useMemo(() => monthFigures(rows, before, cut), [rows, before, cut]);

  // Tháng trống: bốn số 0 kèm "giảm 100%" không nói thêm gì ngoài tiêu đề.
  const blank = c.income === 0 && c.out === 0;
  const short = c.left < 0;
  const M = capital(w.month(month));
  const scale = Math.max(c.income, c.out, 1);
  const kept = c.income > 0 ? Math.round((c.left / c.income) * 100) : 0;
  const versus = cut !== null ? t(`the same days of ${w.month(before)}`, `cùng kỳ ${w.month(before)}`) : w.month(before);
  const d = c.left - p.left;
  const parts = [
    [t("salary", "lương"), c.salary], [t("business", "kinh doanh"), c.business], [t("other", "khác"), c.other],
  ].filter(([, v]) => Number(v) > 0).map(([n, v]) => `${n} ${money(Number(v))}`).join(", ");
  const flex = (v: number) => ({ flex: `${v / scale} 0 0` });
  const segs = [
    { cls: "fx-out", flow: "out" as const, tone: undefined, name: t("Personal spending", "Chi cá nhân"), v: c.own },
    { cls: "fx-out hatch", flow: "out" as const, tone: "hatch" as const, name: t("Project spending", "Chi dự án"), v: c.project },
    { cls: "fx-out soft", flow: "out" as const, tone: "soft" as const, name: t("Principal repaid", "Trả gốc"), v: c.principal },
    { cls: "fx-in", flow: "in" as const, tone: undefined, name: t("Left over", "Còn lại"), v: c.left },
  ].filter((x) => x.v > 0);

  return (
    <GlassCard className="fx">
      <CardHead
        serif
        title={
          blank
            ? t(`Nothing recorded in ${M} yet`, `${M} chưa ghi khoản nào`)
            : short
              ? t(`${M}: ${money(-c.left)} more went out than came in`, `${M} chi quá thu ${money(-c.left)}`)
              : t(`${M}: ${money(c.left)} left, ${kept}% of income kept`, `${M} còn lại ${money(c.left)}, giữ được ${kept}% tiền thu về`)
        }
        subtitle={
          blank ? undefined : cut !== null
            ? t(`Up to day ${cut}. Changes are against ${versus}.`, `Tính tới ngày ${cut}. Mức tăng giảm so với ${versus}.`)
            : t(`The whole of ${w.monthYear(month)}, against the whole of ${w.monthYear(before)}.`, `Trọn tháng ${w.monthYear(month)}, so với trọn tháng ${w.monthYear(before)}.`)
        }
      />
      {!blank && <div className="fx-eq">
        <div>
          <span className="op" aria-hidden /><div className="l">{t("Income", "Thu")}</div><div className="v">{full(c.income)}</div>
          <div className="n"><Delta pct={pctChange(c.income, p.income)} upIsGood />{parts && <p>{parts}</p>}</div>
        </div>
        <div>
          <span className="op" aria-label={t("minus", "trừ")}>−</span><div className="l">{t("Spending", "Chi tiêu")}</div><div className="v">{full(c.spend)}</div>
          <div className="n"><Delta pct={pctChange(c.spend, p.spend)} upIsGood={false} /><p>{t(`personal ${money(c.own)}, projects ${money(c.project)}`, `cá nhân ${money(c.own)}, dự án ${money(c.project)}`)}</p></div>
        </div>
        <div>
          <span className="op" aria-label={t("minus", "trừ")}>−</span><div className="l">{t("Loan principal", "Trả gốc nợ")}</div><div className="v">{full(c.principal)}</div>
          <div className="n">{c.principal ? t("not spending, but it still leaves your account", "không phải chi tiêu, nhưng tiền vẫn rời ví") : t("no principal paid this month", "tháng này không trả gốc")}</div>
        </div>
        <div className="res">
          <span className="op" aria-label={t("equals", "bằng")}>=</span><div className="l">{t("Left over", "Còn lại")}</div><div className={`v ${short ? "fx-bad" : ""}`}>{full(c.left)}</div>
          <div className="n">{Math.abs(d) < 1000 ? t(`same as ${versus}`, `bằng ${versus}`) : t(`${money(Math.abs(d))} ${d > 0 ? "more" : "less"} than ${versus}`, `${d > 0 ? "hơn" : "kém"} ${money(Math.abs(d))} so với ${versus}`)}</div>
        </div>
      </div>}
      {segs.length > 0 && (
        <>
          <div className="fx-flow" aria-hidden>
            {segs.map((x) => <i key={x.name} className={x.cls} style={flex(x.v)} />)}
            {short && <u style={{ left: `${(c.income / scale) * 100}%` }} />}
          </div>
          <FlowKeys items={segs.map((x) => ({ flow: x.flow, tone: x.tone, name: x.name, value: money(x.v) }))} />
          {short && <p className="fx-sub">{t(`The tick is where income ends: ${money(c.income)}.`, `Vạch đứng là mức thu: ${money(c.income)}.`)}</p>}
        </>
      )}
    </GlassCard>
  );
}

/** Thu và tiền ra 12 tháng, bấm một tháng để xem. */
export function InOutYear({ rows, month, today, onMonth, words: w }: { rows: LedgerRow[]; month: string; today: string; onMonth: (m: string) => void; words: Words }) {
  const { t, money } = w;
  const months = chartMonths(month, today);
  const key = months[0];
  const all = useMemo(() => chartMonths(month, today).map((m) => monthFigures(rows, m)), [rows, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const starts = [firstMonth(rows, "in"), firstMonth(rows, "out")].filter((m): m is string => m !== null).sort()[0];
  // Tháng đang chạy chưa trọn, tháng trước ngày bắt đầu ghi sổ thì không có gì: không đếm.
  const closed = all.filter((f) => cutOf(f.month, today) === null && f.month < today.slice(0, 7) && starts && f.month >= starts);
  const won = closed.filter((f) => f.left >= 0).length;
  return (
    <GlassCard className="fx">
      <CardHead
        title={<span className="fx-h3">{closed.length ? t(`Income covered everything in ${won} of ${closed.length} finished months`, `${won}/${closed.length} tháng đã trọn thu nhiều hơn tiền ra`) : t("Income and money out", "Thu và tiền ra")}</span>}
        subtitle={t(`Money out = spending + loan principal. The number is what ${w.month(month)} has left. Tap a month to open it.`, `Tiền ra = chi tiêu + trả gốc nợ. Số trên cột là phần còn lại của ${w.month(month)}. Bấm một tháng để xem.`)}
      />
      <FlowKeys items={[{ flow: "in", name: t("Income", "Thu") }, { flow: "out", name: t("Money out", "Tiền ra") }]} />
      <MonthBars
        months={all.map((f) => f.month)} selected={month} onSelect={onMonth} words={w} note={(i) => money(all[i].left)}
        label={t("Income and money out over 12 months", "Thu và tiền ra 12 tháng")}
        stacks={[[{ name: t("Income", "Thu"), flow: "in", values: all.map((f) => f.income) }], [{ name: t("Money out", "Tiền ra"), flow: "out", values: all.map((f) => f.out) }]]}
      />
      <NumberTable
        words={w}
        head={[t("Month", "Tháng"), t("Income", "Thu"), t("Spending", "Chi tiêu"), t("Principal", "Trả gốc"), t("Left", "Còn lại")]}
        rows={all.map((f) => [w.monthYear(f.month), money(f.income), money(f.spend), money(f.principal), money(f.left)])}
      />
    </GlassCard>
  );
}
