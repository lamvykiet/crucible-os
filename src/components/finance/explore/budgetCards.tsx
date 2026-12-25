"use client";

import type { CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { formatVND } from "@/lib/formatMoney";
import { Barcode, Trio } from "./parts";
import Pills from "./Pills";
import { tipOf } from "./tip";
import { capital, type Words } from "./words";

/** Kiểu số liệu của `api/finance/budgets` và hai thẻ lớn của tab Ngân sách. */

export type Level = "none" | "ok" | "near" | "over" | "hit";
export interface BudgetRow {
  id: string | null; group: string; budget: number; actual: number; remaining: number;
  pct: number | null; level: Level; unbudgeted: boolean; inactive: boolean;
}
export interface MonthData {
  rows: BudgetRow[];
  totals: { budget: number; actual: number; unbudgetedActual: number; remaining: number; pct: number | null; level: Level };
  overGroups: string[];
  previous: { period: string; count: number };
}
interface Cell { month: string; budget: number; actual: number; pct: number | null; level: Level; future: boolean }
export interface YearData {
  year: string;
  evaluation: {
    months: Cell[];
    groups: { group: string; cells: Cell[]; totalBudget: number; totalActual: number; pct: number | null; level: Level }[];
    totalBudget: number; totalActual: number; pctToDate: number | null; level: Level;
    monthsOver: number; monthsHit: number; monthsEvaluated: number; monthsWithBudget: number;
  };
}

/** Khối đặc: còn bao nhiêu để chi (hoặc còn thiếu bao nhiêu để đạt mục tiêu thu). */
export function BudgetHero({ data, income, month, day, days, words: w }: { data: MonthData; income: boolean; month: string; /** Ngày hôm nay nếu tháng đang chạy. */ day: number | null; days: number; words: Words }) {
  const { t, money, full } = w;
  const M = w.month(month);
  const { budget, actual, unbudgetedActual: loose } = data.totals;
  const left = budget - actual;
  const part = budget > 0 ? actual / budget : 0;
  const now = day === null ? null : day / days;
  // Mục tiêu thu làm tròn XUỐNG: còn thiếu 50k mà hiện 100% là nói sai.
  const pc = income ? Math.floor(part * 100) : Math.round(part * 100);
  const title = budget <= 0
    ? income ? t(`No income target for ${M} yet`, `${capital(M)} chưa có mục tiêu thu`) : t(`No budget for ${M} yet`, `${capital(M)} chưa có ngân sách`)
    : income
      ? left <= 0 ? t(`${capital(M)} reached its income target`, `${capital(M)} đã đạt mục tiêu thu`) : t(`${pc}% of the income target reached`, `Đã đạt ${pc}% mục tiêu thu`)
      : left < 0 ? t(`${capital(M)} is over budget`, `${capital(M)} đã vượt ngân sách`)
      : now !== null && part > now + 0.03 ? t("Spending faster than the budget allows", "Tiêu nhanh hơn nhịp ngân sách")
      : now === null ? t(`${capital(M)} stayed within budget`, `${capital(M)} giữ trong ngân sách`)
      : t("Still within the budget's pace", "Vẫn trong nhịp ngân sách");
  const under = income
    ? left > 0 ? t("still to go", "còn thiếu so với mục tiêu") : t("above target", "vượt mục tiêu")
    : left < 0 ? t("spent beyond the budget", "đã chi quá ngân sách") : t("left to spend", "còn lại để chi");
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      {budget > 0 ? (
        <>
          <div className="fs-big">{full(Math.abs(left)).replace(/\s*₫$/, "")}<small> ₫</small></div>
          <p className="fs-sub fs-vs">{under}</p>
          <Barcode part={part} over={!income} now={income ? null : now} label={income ? t(`${pc}% of target`, `Đạt ${pc}% mục tiêu`) : t(`${pc}% of budget used`, `Đã dùng ${pc}% ngân sách`)} />
          <div className="fs-codel">
            <span>{income ? t("Reached", "Đạt") : t("Used", "Đã dùng")} <b>{pc}%</b></span>
            {!income && now !== null && <span>{t(`Tick: day ${day} of ${days}`, `Vạch: ngày ${day}/${days}`)}</span>}
          </div>
        </>
      ) : (
        <p className="fs-sub fs-noplan">
          {income ? t("Set a target for each group below.", "Đặt mục tiêu cho từng nhóm ở bên dưới.")
            : data.previous.count > 0 ? t("Set an amount for each group below, or copy last month's.", "Đặt số cho từng nhóm ở bên dưới, hoặc chép từ tháng trước.")
            : t("Set an amount for each group below.", "Đặt số cho từng nhóm ở bên dưới.")}
        </p>
      )}
      {loose !== 0 && (
        <p className="fs-sub" style={{ marginBottom: 14 }}>
          {income ? t(`${money(loose)} came from groups with no target.`, `${money(loose)} thu từ nhóm chưa đặt mục tiêu.`) : t(`${money(loose)} went to groups with no budget.`, `${money(loose)} chi ở nhóm chưa đặt ngân sách.`)}
        </p>
      )}
      <Trio items={[
        budget > 0 ? [income ? t("Target", "Mục tiêu") : t("Budget", "Ngân sách"), money(budget)] : null,
        [income ? t("Received", "Đã thu") : t("Spent", "Đã chi"), money(budget > 0 ? actual : actual + loose)],
        !income && left > 0 && day !== null && day < days ? [t("Left per day", "Còn mỗi ngày"), money(left / (days - day))] : null,
      ]} />
    </GlassCard>
  );
}

const TINT: Record<Level, string> = {
  none: "var(--fill)",
  ok: "color-mix(in srgb, var(--acc) 20%, transparent)",
  near: "color-mix(in srgb, var(--warn) 34%, transparent)",
  over: "color-mix(in srgb, var(--bad) 34%, transparent)",
  hit: "color-mix(in srgb, var(--good) 34%, transparent)",
};

/** Cả năm: mỗi tháng một cột phần trăm, rồi từng nhóm từng tháng. */
export function BudgetYear({ data, failed, year, onYear, month, onMonth, income, words: w }: {
  data: YearData | null; failed: boolean; year: number; onYear: (y: number) => void; month: string; onMonth: (m: string) => void; income: boolean; words: Words;
}) {
  const { t, money, full, label } = w;
  const e = data?.evaluation;
  const title = !e ? t(`Budget in ${year}`, `Ngân sách năm ${year}`)
    : e.monthsWithBudget === 0 ? income ? t(`No income targets for ${year}`, `Năm ${year} chưa có mục tiêu thu`) : t(`No budget for ${year}`, `Năm ${year} chưa có ngân sách`)
    : e.monthsEvaluated === 0 ? t(`${year} has not started yet`, `Năm ${year} chưa bắt đầu`)
    : income ? t(`Target met in ${e.monthsHit} of ${e.monthsEvaluated} months of ${year}`, `Năm ${year} đạt mục tiêu ${e.monthsHit}/${e.monthsEvaluated} tháng`)
    : e.monthsOver === 0 ? t(`${year} has not gone over budget`, `Năm ${year} chưa tháng nào vượt ngân sách`)
    : t(`Over budget in ${e.monthsOver} of ${e.monthsEvaluated} months of ${year}`, `Năm ${year} vượt ngân sách ${e.monthsOver}/${e.monthsEvaluated} tháng`);
  const mark = (c: { pct: number | null; level: Level }) => `${!income && c.level === "over" ? "▲" : ""}${c.pct ?? 0}`;
  const cellText = (c: Cell) => (c.future ? "" : c.budget === 0 ? (c.actual !== 0 ? money(c.actual) : "") : mark(c));
  const cellTitle = (name: string, c: Cell) => `${name}, ${w.month(c.month)}: ${c.future ? t("not yet", "chưa tới") : `${formatVND(c.actual)} / ${c.budget > 0 ? formatVND(c.budget) : t("no budget", "chưa đặt")}`}`;
  const bg = (l: Level) => ({ "--t": TINT[l] }) as CSSProperties;
  return (
    <GlassCard className="fs-w12">
      <div className="fs-hd">
        <h2 className="fs-h">{title}</h2>
        <div className="flex items-center gap-1">
          <button type="button" className="c-btn c-btn-secondary c-btn-icon min-h-11 min-w-11" onClick={() => onYear(year - 1)} aria-label={t("Previous year", "Năm trước")}><ChevronLeft size={16} /></button>
          <span className="num px-3 font-medium" aria-live="polite">{year}</span>
          <button type="button" className="c-btn c-btn-secondary c-btn-icon min-h-11 min-w-11" onClick={() => onYear(year + 1)} aria-label={t("Next year", "Năm sau")}><ChevronRight size={16} /></button>
        </div>
      </div>
      {failed ? <p className="fs-sub" style={{ color: "var(--bad-t)" }}>{t("Could not load the year review.", "Chưa đọc được đánh giá năm.")}</p>
        : !e ? <p className="fs-sub">{t("Loading…", "Đang tải…")}</p>
        : e.groups.length === 0 ? <p className="fs-sub">{t("Set a budget for some months and this fills in as you spend.", "Đặt ngân sách cho vài tháng, phần này sẽ đầy dần theo số đã chi.")}</p>
        : (
          <>
            <p className="fs-keys">
              <span>{income ? t("Received so far", "Đã thu tới nay") : t("Spent so far", "Đã chi tới nay")} <b>{money(e.totalActual)}</b></span>
              <span>{income ? t("Year target", "Mục tiêu cả năm") : t("Year budget", "Ngân sách cả năm")} <b>{money(e.totalBudget)}</b></span>
              {e.pctToDate !== null && <span>{income ? t("Reached to date", "Đạt tới nay") : t("Used to date", "Đã dùng tới nay")} <b>{e.pctToDate}%</b></span>}
            </p>
            {e.monthsWithBudget > 0 && (
              <Pills
                height={150} onPick={onMonth}
                label={t("Share of budget used each month, tap one to open it", "Phần ngân sách đã dùng từng tháng, bấm một tháng để mở")}
                average={{ value: 100, label: income ? t("Dashed line: the full target", "Vạch đứt: trọn mục tiêu") : t("Dashed line: the full budget", "Vạch đứt: trọn ngân sách") }}
                data={e.months.map((c) => {
                  const has = !c.future && c.budget > 0;
                  return {
                    key: c.month, value: has ? c.pct ?? 0 : 0, label: has ? `${c.pct}%` : "", on: c.month === month,
                    x: w.monthShort(c.month),
                    tip: tipOf(capital(w.month(c.month)), c.future ? t("Not here yet", "Chưa tới") : full(c.actual), c.budget > 0 ? t(`of ${full(c.budget)}`, `trên ${full(c.budget)}`) : t("No budget set", "Chưa đặt ngân sách")),
                    aria: cellTitle(t("Total", "Tổng"), c),
                  };
                })}
              />
            )}
            <div className="fs-heat" role="region" aria-label={t("Each group, month by month", "Từng nhóm, từng tháng")} tabIndex={0}>
              <table>
                <thead><tr><th scope="col">{t("Group", "Nhóm")}</th>{e.months.map((c) => <th key={c.month} scope="col">{w.monthShort(c.month)}</th>)}<th scope="col">{t("Year", "Năm")}</th></tr></thead>
                <tbody>
                  {e.groups.map((g) => (
                    <tr key={g.group}>
                      <th scope="row" title={label(g.group)}>{label(g.group)}</th>
                      {g.cells.map((c) => <td key={c.month} style={bg(c.level)} title={cellTitle(label(g.group), c)}>{cellText(c)}</td>)}
                      <td style={bg(g.level)} title={`${formatVND(g.totalActual)} / ${formatVND(g.totalBudget)}`}><b>{g.pct === null ? "" : mark(g)}</b></td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">{t("Total", "Tổng")}</th>
                    {e.months.map((c) => <td key={c.month} style={bg(c.level)} title={cellTitle(t("Total", "Tổng"), c)}><b>{c.future || c.budget === 0 ? "" : mark(c)}</b></td>)}
                    <td style={bg(e.level)} title={`${formatVND(e.totalActual)} / ${formatVND(e.totalBudget)}`}><b>{e.pctToDate === null ? "" : mark({ pct: e.pctToDate, level: e.level })}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="fs-keys">
              {(income
                ? [["ok", t("Below target", "Chưa đạt")], ["hit", t("Target met", "Đạt mục tiêu")]]
                : [["ok", t("Under 85%", "Dưới 85%")], ["near", t("85 to 100%", "85 đến 100%")], ["over", t("▲ Over budget", "▲ Vượt ngân sách")]]
              ).map(([l, text]) => <span key={l}><i style={{ background: TINT[l as Level] }} />{text}</span>)}
              <span>{t("Numbers are % of budget; an amount means no budget was set.", "Số là % ngân sách; ô ghi số tiền là nhóm chưa đặt ngân sách.")}</span>
            </p>
          </>
        )}
    </GlassCard>
  );
}
