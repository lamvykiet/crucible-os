"use client";

import { useMemo, type ReactNode } from "react";
import { GlassCard } from "@/components/charts/GlassCard";
import { Delta } from "@/components/charts/ChartCard";
import { pctChange } from "@/lib/viz";
import { shiftMonth } from "@/lib/budgets";
import { countOf, cutOf, daysIn, firstMonth, monthFigures, monthsBack, type LedgerRow } from "@/lib/explore";
import type { BudgetLine } from "@/lib/useExplore";
import { capital, type Words } from "./words";

/** Khối đặc đầu mỗi tab: một câu kết luận, một con số, một thước đo. Mỗi trang đúng một khối. */

interface Props { rows: LedgerRow[]; month: string; today: string; words: Words }

function Trio({ items }: { items: ([string, ReactNode] | null)[] }) {
  return <dl className="fs-trio">{items.filter((x) => x !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

const TICKS = 47;
/** Đồng hồ nửa vòng. `mark` là chấm so sánh. */
function Gauge({ rate, mark }: { rate: number; mark: number | null }) {
  const at = (f: number) => Math.PI * (1 + Math.min(1, Math.max(0, f)));
  const p = (r: number, a: number) => [(150 + r * Math.cos(a)).toFixed(1), (142 + r * Math.sin(a)).toFixed(1)];
  return (
    <svg viewBox="0 0 300 148" aria-hidden>
      {Array.from({ length: TICKS }, (_, i) => {
        const f = i / (TICKS - 1), lit = rate > 0 && f <= rate;
        const [x1, y1] = p(106, at(f)), [x2, y2] = p(lit ? 134 : 128, at(f));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={lit ? "var(--acc)" : "var(--trk)"} strokeWidth={4.5} strokeLinecap="round" />;
      })}
      {mark !== null && <circle cx={p(93, at(mark))[0]} cy={p(93, at(mark))[1]} r={5} fill="var(--rg-1)" stroke="var(--acc)" strokeWidth={1.5} />}
    </svg>
  );
}

/** Tổng quan: thu − chi tiêu − trả gốc = giữ lại, tính theo phần trăm tiền vào. */
export function KeptHero({ rows, month, today, words: w }: Props) {
  const { t, money } = w;
  const cut = cutOf(month, today);
  const before = shiftMonth(month, -1);
  const c = useMemo(() => monthFigures(rows, month), [rows, month]);
  const p = useMemo(() => monthFigures(rows, before, cut), [rows, before, cut]);
  // Gộp cả ba tháng rồi mới chia, để tháng thu ít không kéo lệch tỷ lệ.
  const past = useMemo(() => monthsBack(month, 3, 1).map((m) => monthFigures(rows, m)).filter((f) => f.income > 0), [rows, month]);
  const pastIncome = past.reduce((a, f) => a + f.income, 0);
  const usual = pastIncome > 0 ? past.reduce((a, f) => a + f.left, 0) / pastIncome : null;
  const rate = c.income > 0 ? c.left / c.income : null;
  const M = w.month(month);
  const pc = rate === null ? null : Math.round(rate * 100);
  const versus = cut !== null ? t(`the same days of ${w.month(before)}`, `cùng kỳ ${w.month(before)}`) : w.month(before);
  const d = c.left - p.left;
  const hasPast = p.income > 0 || p.out > 0;
  const change = (now: number, was: number, upIsGood: boolean) => (was > 0 ? <Delta pct={pctChange(now, was)} upIsGood={upIsGood} plain /> : null);
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">
        {rate === null
          ? t(`${capital(M)}: ${money(c.out)} went out, no income recorded yet`, `${capital(M)} đã ra ${money(c.out)}, chưa ghi khoản thu nào`)
          : c.left < 0 ? t(`${capital(M)}: ${money(-c.left)} more went out than came in`, `${capital(M)} chi quá tiền vào ${money(-c.left)}`)
          : t(`${money(c.left)} kept in ${M}`, `Giữ lại được ${money(c.left)} trong ${M}`)}
      </h2>
      <div className="fs-gauge" role="img" aria-label={pc === null ? t("No income recorded", "Chưa ghi thu nhập") : t(`${pc}% of income kept`, `Giữ lại ${pc}% tiền vào`)}>
        <Gauge rate={rate ?? 0} mark={usual} />
        <div><b>{pc === null ? "–" : <>{String(pc).replace("-", "−")}<small>%</small></>}</b><p className="fs-sub">{t("of income left", "tiền vào còn lại")}</p></div>
      </div>
      <div className="fs-gaugeby">
        {usual !== null && <p><i aria-hidden />{t(`Average of the ${past.length} months before: ${Math.round(usual * 100)}%`, `Trung bình ${past.length} tháng trước: ${String(Math.round(usual * 100)).replace("-", "−")}%`)}</p>}
        {hasPast && <p>{Math.abs(d) < 10_000 ? t(`Same as ${versus}`, `Bằng ${versus}`) : t(`${money(Math.abs(d))} ${d > 0 ? "more" : "less"} than ${versus}`, `${d > 0 ? "Hơn" : "Kém"} ${versus} ${money(Math.abs(d))}`)}</p>}
      </div>
      <Trio items={[
        [t("Money in", "Tiền vào"), <>{money(c.income)}{change(c.income, p.income, true)}</>],
        [t("Spending", "Chi tiêu"), <>{money(c.spend)}{change(c.spend, p.spend, false)}</>],
        [t("Loan principal", "Trả gốc nợ"), money(c.principal)],
      ]} />
    </GlassCard>
  );
}

const BARS = 60;
/** Dải vạch: phần đã đạt sáng lên, phần vượt đổi màu, vạch đứng là hôm nay. */
function Barcode({ part, over, now, label }: { part: number; over?: boolean; now: number | null; label: string }) {
  const past = over && part > 1 ? 1 - Math.min(part - 1, 1) : 2;
  return (
    <div className="fs-code" role="img" aria-label={label}>
      {Array.from({ length: BARS }, (_, i) => {
        const f = (i + 0.5) / BARS;
        return <i key={i} className={f > part ? "" : f > past ? "o" : "l"} />;
      })}
      {now !== null && <u style={{ left: `${now * 100}%` }} />}
    </div>
  );
}

function Plan({ budgets, empty, children }: { budgets: BudgetLine[] | null | undefined; empty: ReactNode; children: (plan: number, used: number) => ReactNode; }) {
  if (!budgets?.length) return <p className="fs-sub fs-noplan">{empty}</p>;
  return children(budgets.reduce((a, b) => a + b.budget, 0), budgets.reduce((a, b) => a + b.actual, 0));
}

function Amount({ now, was, upIsGood, versus, words: w }: { now: number; was: number; upIsGood: boolean; versus: string; words: Words }) {
  return (
    <>
      <div className="fs-big">{w.full(now).replace(/\s*₫$/, "")}<small> ₫</small></div>
      {(now !== 0 || was !== 0) && <p className="fs-sub fs-vs">{was ? <><Delta pct={pctChange(now, was)} upIsGood={upIsGood} /> {w.t(`against ${versus} (${w.money(was)})`, `so với ${versus} (${w.money(was)})`)}</> : w.t(`Nothing recorded in ${versus}`, `${capital(versus)} không có khoản nào`)}</p>}
    </>
  );
}

function useMonth(rows: LedgerRow[], month: string, today: string, w: Words) {
  const cut = cutOf(month, today);
  const before = shiftMonth(month, -1);
  const c = useMemo(() => monthFigures(rows, month), [rows, month]);
  const p = useMemo(() => monthFigures(rows, before, cut), [rows, before, cut]);
  const versus = cut !== null ? w.t(`the same days of ${w.month(before)}`, `cùng kỳ ${w.month(before)}`) : w.month(before);
  return { cut, c, p, versus, days: daysIn(month) };
}

export function SpendHero({ rows, month, today, words: w, budgets }: Props & { budgets: BudgetLine[] | null | undefined }) {
  const { t, money } = w;
  const { cut, c, p, versus, days } = useMonth(rows, month, today, w);
  const M = w.month(month);
  const plan = budgets?.reduce((a, b) => a + b.budget, 0) ?? 0;
  const used = budgets?.reduce((a, b) => a + b.actual, 0) ?? 0;
  const part = plan > 0 ? used / plan : 0;
  const now = cut === null ? null : cut / days;
  const title = plan > 0
    ? used > plan ? t(`${money(used - plan)} over budget`, `Đã vượt ngân sách ${money(used - plan)}`)
      : now === null ? t(`${capital(M)} stayed within budget, ${money(plan - used)} unspent`, `${capital(M)} giữ trong ngân sách, dư ${money(plan - used)}`)
      : part > now + 0.03 ? t("Spending faster than the budget allows", "Tiêu nhanh hơn nhịp ngân sách")
      : t("Still within the budget's pace", "Vẫn trong nhịp ngân sách")
    : c.spend > 0 ? t(`${money(c.spend)} spent in ${M}`, `${capital(M)} chi ${money(c.spend)}`)
    : t(`No spending recorded in ${M} yet`, `${capital(M)} chưa ghi khoản chi nào`);
  // Trả gốc nằm trong ngân sách nhóm nợ nhưng không nằm trong con số chi tiêu lớn ở trên.
  const principal = rows.reduce((a, r) => (r.kind === "principal" && r.date.startsWith(month) && budgets?.some((b) => b.group === r.group) ? a + r.amount : a), 0);
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <Amount now={c.spend} was={p.spend} upIsGood={false} versus={versus} words={w} />
      <Plan budgets={budgets} empty={
        budgets === null ? t("Could not read the budget for this month.", "Chưa đọc được ngân sách tháng này.")
        : budgets === undefined ? t("Reading the budget…", "Đang đọc ngân sách…")
        : t("No budget set for this month. Set one in the Budget tab to see the pace here.", "Tháng này chưa đặt ngân sách. Đặt ở tab Ngân sách để thấy nhịp chi tại đây.")
      }>
        {() => (
          <>
            <Barcode part={part} over now={now} label={t(`${Math.round(part * 100)}% of budget used`, `Đã dùng ${Math.round(part * 100)}% ngân sách`)} />
            <div className="fs-codel">
              <span>{t("Used", "Đã dùng")} <b>{Math.round(part * 100)}%</b> {t("of", "của")} {money(plan)}{principal > 0 && t(`, with ${money(principal)} loan principal`, `, tính cả ${money(principal)} trả gốc`)}</span>
              {now !== null && <span>{t(`Tick: day ${cut}`, `Vạch: ngày ${cut}`)}</span>}
            </div>
          </>
        )}
      </Plan>
      <Trio items={[
        [t("Per day", "Mỗi ngày"), money(c.spend / (cut ?? days))],
        plan > 0 && cut !== null && cut < days ? [t("Left per day", "Còn được tiêu mỗi ngày"), money(Math.max(0, (plan - used) / (days - cut)))] : null,
        c.project > 0 ? [t("For projects", "Cho dự án"), money(c.project)] : null,
        c.principal > 0 ? [t("Loan principal", "Trả gốc nợ"), money(c.principal)] : null,
      ]} />
    </GlassCard>
  );
}

export function IncomeHero({ rows, month, today, words: w, budgets }: Props & { budgets: BudgetLine[] | null | undefined }) {
  const { t, money } = w;
  const { cut, c, p, versus } = useMonth(rows, month, today, w);
  const M = w.month(month);
  const goal = budgets?.reduce((a, b) => a + b.budget, 0) ?? 0;
  const got = budgets?.reduce((a, b) => a + b.actual, 0) ?? 0;
  // Làm tròn XUỐNG: còn thiếu 50k mà hiện 100% là nói sai.
  const pc = goal > 0 ? Math.floor((got / goal) * 100) : 0;
  const extra = c.income > 0 ? Math.round(((c.income - c.salary) / c.income) * 100) : 0;
  const title = c.income === 0 ? t(`No income recorded in ${M} yet`, `${capital(M)} chưa ghi khoản thu nào`)
    : goal > 0
      ? got >= goal ? t(`${money(got - goal)} over the income target`, got - goal < 500 ? "Vừa đủ mục tiêu thu" : `Vượt mục tiêu thu ${money(got - goal)}`)
        : cut === null ? t(`${capital(M)} fell ${money(goal - got)} short of target`, `${capital(M)} thiếu ${money(goal - got)} so với mục tiêu`)
        : t(`${money(goal - got)} to go to reach the target`, `Còn ${money(goal - got)} nữa là đủ mục tiêu`)
      : extra > 0 ? t(`${extra}% of ${M} came from outside salary`, `${extra}% tiền thu ${M} đến từ ngoài lương`)
      : t(`All of ${M} was salary`, `Tiền thu ${M} đều là lương`);

  const year = month.slice(0, 4);
  const start = firstMonth(rows, "in");
  const inYear = rows.filter((r) => r.kind === "income" && r.date.slice(0, 4) === year && r.date.slice(0, 7) <= month);
  const yearSum = inYear.reduce((a, r) => a + r.amount, 0);
  const from = start && start > `${year}-01` ? Number(start.slice(5, 7)) : 1;
  const mine = rows.filter((r) => r.kind === "income" && r.date.startsWith(month));
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <Amount now={c.income} was={p.income} upIsGood versus={versus} words={w} />
      <Plan budgets={budgets} empty={
        budgets === null ? t("Could not read the target for this month.", "Chưa đọc được mục tiêu thu tháng này.")
        : budgets === undefined ? t("Reading the target…", "Đang đọc mục tiêu thu…")
        : t("No income target set. Set one in the Budget tab to track it here.", "Tháng này chưa đặt mục tiêu thu. Đặt ở tab Ngân sách để theo dõi tại đây.")
      }>
        {() => (
          <>
            <Barcode part={got / goal} now={null} label={t(`${pc}% of target`, `Đạt ${pc}% mục tiêu`)} />
            <div className="fs-codel"><span>{t("Reached", "Đạt")} <b>{pc}%</b> {t("of", "của")} {money(goal)}</span></div>
          </>
        )}
      </Plan>
      <Trio items={[
        [t(`${year} so far`, month === today.slice(0, 7) ? `Từ đầu năm ${year}` : `${year}, tới ${M}`), money(yearSum)],
        [t("Monthly average", "Bình quân tháng"), money(yearSum / Math.max(1, Number(month.slice(5, 7)) - from + 1))],
        [t("Payments this month", "Số khoản"), countOf(mine)],
      ]} />
    </GlassCard>
  );
}
