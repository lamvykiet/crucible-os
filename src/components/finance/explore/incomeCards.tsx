"use client";

import { useMemo, type ReactNode } from "react";
import { GlassCard } from "@/components/charts/GlassCard";
import { groupIcon } from "@/lib/groupViz";
import { Sigma } from "lucide-react";
import { chartMonths, cutOf, dayOf, incomeSource, monthFigures, monthOf, monthsBack, sumOf, type IncomeSource, type LedgerRow } from "@/lib/explore";
import type { BudgetLine } from "@/lib/useExplore";
import { paint, Tile, type Look, type LookOf } from "./look";
import Pills from "./Pills";
import { tipOf, useTip } from "./tip";
import { capital, useWidth, type Words } from "./words";

/** Nhóm thu cùng họ với chiều Nguồn: lương ô 2, nghề phụ ô 1, còn lại chia các ô khác. */
const GOAL_SLOT: Record<string, number> = { "Main Income": 2, "Side Income": 1, Business: 1 };
const FREE_SLOTS = [4, 6, 3];
const MAX_GOALS = 3;

/** Màu của các nhóm thu, theo thứ tự đã xếp; nhóm quen thuộc giữ màu của chiều Nguồn. */
export function goalLooks(groups: string[]): Look[] {
  const slots = groups.reduce<number[]>((acc, g) => {
    const want = GOAL_SLOT[g];
    return [...acc, want && !acc.includes(want) ? want : FREE_SLOTS.find((s) => !acc.includes(s)) ?? 5];
  }, []);
  return groups.map((g, i) => ({ slot: slots[i], shade: 100, icon: groupIcon(g), letter: "" }));
}

/** Vòng đồng tâm: mỗi mục tiêu thu một vòng, chạm đích là khép kín. */
export function GoalCard({ goals, words: w, more }: { goals: BudgetLine[]; words: Words; /** Câu chỉ chỗ xem các mục tiêu không vẽ. */ more?: string }) {
  const { t, money, full, label } = w;
  const { on: tip, layer } = useTip();
  const top = [...goals].sort((a, b) => b.budget - a.budget).slice(0, MAX_GOALS);
  const looks = goalLooks(top.map((g) => g.group));
  const rings = top.map((g, i) => ({ key: g.group, name: label(g.group), got: g.actual, goal: g.budget, look: looks[i] }));
  if (goals.length > 1) rings.unshift({ key: "all", name: t("Total income", "Tổng mục tiêu"), got: goals.reduce((a, g) => a + g.actual, 0), goal: goals.reduce((a, g) => a + g.budget, 0), look: { slot: 5, shade: 100, icon: Sigma, letter: "" } });
  const behind = [...rings.filter((r) => r.key !== "all" && r.got < r.goal)].sort((a, b) => a.got / a.goal - b.got / b.goal)[0];
  const step = rings.length > 3 ? 27 : 30, sw = rings.length > 3 ? 20 : 24;
  const title = !behind ? t("Every income target is met", "Mọi mục tiêu thu đều đã đạt")
    : behind.got <= 0 ? t(`Nothing yet for ${behind.name}`, `${behind.name} tháng này chưa có khoản nào`)
    : t(`${behind.name} is at ${Math.floor((behind.got / behind.goal) * 100)}% of its target`, `${behind.name} mới đạt ${Math.floor((behind.got / behind.goal) * 100)}% mục tiêu`);
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      <div className="fs-split even">
        <svg className="fs-goals" viewBox="0 0 260 260" role="img" aria-label={rings.map((r) => `${r.name} ${Math.floor((r.got / r.goal) * 100)}%`).join(", ")}>
          {rings.map((r, i) => {
            const R = 114 - i * step, C = 2 * Math.PI * R, f = r.got / r.goal, extra = Math.min(Math.max(f - 1, 0), 0.96);
            const arc = { cx: 130, cy: 130, r: R, fill: "none", strokeWidth: sw, strokeLinecap: "round" as const, transform: "rotate(-90 130 130)" };
            return (
              <g key={r.key} {...tip(tipOf(r.name, full(r.got), t(`of ${full(r.goal)}`, `trên ${full(r.goal)}`)))}>
                <circle cx={130} cy={130} r={R} fill="none" stroke={paint(r.look)} strokeOpacity={0.2} strokeWidth={sw} />
                {f > 0 && <circle {...arc} stroke={paint(r.look)} strokeDasharray={`${Math.min(f, 1) * C} ${C}`} />}
                {extra > 0 && <circle {...arc} stroke={`color-mix(in srgb, ${paint(r.look)} 74%, #000)`} strokeDasharray={`${extra * C} ${C}`} />}
              </g>
            );
          })}
        </svg>
        <ul className="fs-rows">
          {rings.map((r) => (
            <li key={r.key}>
              <div className="fs-row tx">
                <Tile look={r.look} />
                <span className="a"><b>{r.name}</b><span>{money(r.got)} / {money(r.goal)}</span></span>
                <span className="z"><b className="lg">{Math.floor((r.got / r.goal) * 100)}%</b></span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {goals.length > MAX_GOALS && <p className="fs-sub">{more ?? t(`${goals.length - MAX_GOALS} more in the Budget tab.`, `Còn ${goals.length - MAX_GOALS} mục tiêu ở tab Ngân sách.`)}</p>}
      {layer}
    </GlassCard>
  );
}

/** Chưa đặt mục tiêu thu: sáu tháng gần nhất thay cho vòng mục tiêu. */
export function SixMonths({ side, rows, month, today, onMonth, words: w, className = "fs-w7", head, foot }: {
  side: "in" | "out"; rows: LedgerRow[]; month: string; today: string; onMonth: (m: string) => void; words: Words; className?: string; head?: ReactNode; foot?: ReactNode;
}) {
  const { t, money, full } = w;
  const value = (m: string) => { const f = monthFigures(rows, m); return side === "in" ? f.income : f.spend; };
  const first = rows.reduce<string | null>((a, r) => (!a || r.date < a ? r.date : a), null)?.slice(0, 7);
  const list = monthsBack(month, 6).filter((m) => first && m >= first).map((m) => ({ m, v: value(m), cut: cutOf(m, today) }));
  const closed = list.filter((x) => x.cut === null);
  const avg = closed.length > 1 ? closed.reduce((a, x) => a + x.v, 0) / closed.length : 0;
  const best = list.reduce((a, x) => (x.v > a.v ? x : a), list[0]);
  const verb = side === "in" ? t("brought in the most", "thu nhiều nhất") : t("cost the most", "chi nhiều nhất");
  return (
    <GlassCard className={className}>
      <div className="fs-hd">
        <h2 className="fs-h">{best?.v > 0 ? t(`${capital(w.month(best.m))} ${verb}: ${money(best.v)}`, `${capital(w.month(best.m))} ${verb} ${list.length} tháng: ${money(best.v)}`) : t("Last 6 months", "6 tháng gần nhất")}</h2>
        {head}
      </div>
      <Pills
        label={t("Last 6 months, tap one to open it", "6 tháng gần nhất, bấm một tháng để xem")} onPick={onMonth}
        average={avg > 0 ? { value: avg, label: t(`Average of finished months: ${money(avg)}`, `Trung bình các tháng đã trọn: ${money(avg)}`) } : undefined}
        data={list.map(({ m, v, cut }) => ({
          key: m, value: v, label: money(v), on: m === month, part: cut !== null,
          x: <>{w.monthShort(m)}{cut !== null && <small>{t(`to day ${cut}`, `đến ${cut}`)}</small>}</>,
          tip: tipOf(capital(w.month(m)), full(v)), aria: `${w.monthYear(m)}: ${full(v)}`,
        }))}
      />
      {foot && <div className="fs-foot">{foot}</div>}
    </GlassCard>
  );
}

const USUAL = 0.6;
/** Lịch tiền về: mười hai tháng xếp chồng, mỗi chấm một khoản, đặt đúng ngày. */
export function PaydayCard({ rows, month, today, words: w, look, onMonth }: { rows: LedgerRow[]; month: string; today: string; words: Words; look: LookOf; onMonth: (m: string) => void }) {
  const { t, full, keyName, label } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const months = useMemo(() => chartMonths(month, today), [month, today]);
  const { seen, title, kinds } = useMemo(() => {
    const seen = rows.filter((r) => r.kind === "income" && r.amount > 0 && months.includes(monthOf(r.date)));
    // Ngày lương = ngày của khoản lương LỚN NHẤT mỗi tháng; thưởng về ngày khác không tính.
    const pay = new Map<string, LedgerRow>();
    for (const r of seen) if (incomeSource(r) === "salary" && r.amount > (pay.get(monthOf(r.date))?.amount ?? 0)) pay.set(monthOf(r.date), r);
    const days = new Map<number, number>();
    for (const r of pay.values()) days.set(dayOf(r.date), (days.get(dayOf(r.date)) ?? 0) + 1);
    const [day, n] = [...days].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
    const title = pay.size < 3 || n / pay.size < USUAL ? t("When the money came in, 12 months", "Tiền về ngày nào trong 12 tháng")
      : n === pay.size ? t(`Salary always lands on day ${day}`, `Lương luôn về ngày ${day}`)
      : t(`Salary landed on day ${day} in ${n} of ${pay.size} months`, `Lương về ngày ${day} trong ${n}/${pay.size} tháng`);
    const kinds = (["salary", "business", "other"] as IncomeSource[]).filter((k) => seen.some((r) => incomeSource(r) === k));
    return { seen, title, kinds };
  }, [rows, months]); // eslint-disable-line react-hooks/exhaustive-deps

  const small = W < 440;
  const rh = small ? 26 : 28, left = 40, H = rh * 12 + 24;
  const step = (W - left - 10) / 31;
  const x = (d: number) => left + 6 + step * (d - 1);
  const top = Math.sqrt(Math.max(1, ...seen.map((r) => r.amount)));
  const size = (v: number) => Math.max(3.5, (Math.sqrt(v) / top) * (small ? 10 : 13));
  return (
    <GlassCard className="fs-w12">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-keys">{kinds.map((k) => <span key={k}><i style={{ background: paint(look("source", k)) }} />{keyName("in", "source", k)}</span>)}</p>
      <div className="fs-plot flow" ref={ref}>
        {W > 0 && (
          <svg height={H} role="group" aria-label={title}>
            {months.map((m, i) => {
              const y = rh * (i + 0.5), on = m === month;
              const list = seen.filter((r) => monthOf(r.date) === m).sort((a, b) => b.amount - a.amount);
              return (
                <g key={m} role="button" tabIndex={0} className="fs-col" aria-pressed={on} aria-label={`${w.monthYear(m)}: ${full(sumOf(list))}`} onClick={() => onMonth(m)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMonth(m); } }}>
                  <rect className="hit" x={0} y={y - rh / 2 + 1} width={W} height={rh - 2} rx={rh / 2 - 1} style={on ? { fill: "var(--fill)" } : undefined} />
                  <text className={on ? "s" : ""} x={8} y={y + 5}>{w.monthShort(m)}</text>
                  <line x1={x(1)} x2={x(31)} y1={y} y2={y} stroke="var(--label3)" strokeWidth={1.5} strokeDasharray={`0 ${step}`} strokeLinecap="round" opacity={0.6} />
                  {list.map((r) => (
                    <circle key={`${r.id}|${r.project}`} cx={x(dayOf(r.date))} cy={y} r={size(r.amount)} fill={paint(look("source", incomeSource(r)))} stroke="var(--vp-bg)" strokeWidth={1.5}
                      {...tip(tipOf(`${keyName("in", "who", r.who)}, ${dayOf(r.date)}/${Number(m.slice(5))}`, full(r.amount), label(r.sub || r.group)))} />
                  ))}
                </g>
              );
            })}
            {[1, 5, 10, 15, 20, 25, 31].map((d) => <text key={d} x={x(d)} y={H - 4} textAnchor="middle">{d}</text>)}
          </svg>
        )}
      </div>
      {layer}
    </GlassCard>
  );
}
