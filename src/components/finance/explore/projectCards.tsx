"use client";

import type { ReactNode } from "react";
import { AlertCircle, ArrowRightLeft, CheckCircle2, Cog, FlaskConical, HandCoins, Layers, Package, Unlink, Users, Zap, type LucideIcon } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { dmy } from "@/lib/dayNav";
import { en } from "@/lib/plural";
import { CLASSIFICATIONS, COST_CATEGORIES, costCategoryOf } from "@/lib/projectCost";
import type { CogsData, LedgerView } from "../ProjectCostPanels";
import { lookStyle, paint, Tile, type Look } from "./look";
import { Barcode, Gauge, Trio } from "./parts";
import NumberTable from "./NumberTable";
import { tipOf, useTip } from "./tip";
import { capital, useWidth, type Words } from "./words";

/**
 * Tab Dự án: đã bỏ vào bao nhiêu, thu về bao nhiêu, bao giờ hoà vốn, mỗi tháng thế nào,
 * tiền đi đâu, đến từ ai. Số liệu là chính các khoản trong sổ có gắn dự án.
 */
export interface ProjectTotals {
  cost: number; revenue: number; profit: number; roiPct: number | null; recoveryPct: number | null; marginPct: number | null;
  budget: number | null; budgetUsedPct: number | null; costCount: number; revenueCount: number; firstDate: string | null; lastDate: string | null;
}
export interface BreakEven { reachedMonth: string | null; shortfall: number; avgMonthlyProfit: number; paceMonths: number; monthsToGo: number | null }
export interface ProjectMonth { name: string; cost: number; revenue: number; profit: number; cumCost: number; cumRevenue: number; cumProfit: number }

/** Tháng/năm sau `months` tháng nữa: mốc hoà vốn ước tính. */
function monthAfter(months: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
/** 55.8 thành "55,8" ở bản tiếng Việt, dấu âm đúng kiểu chữ. */
const dec = (n: number, vi: boolean) => (vi ? String(n).replace(".", ",") : String(n)).replace("-", "−");
const signed = (n: number, money: (n: number) => string) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${money(Math.abs(n))}`;

export function ProjectHero({ totals: s, breakEven: b, words: w }: { totals: ProjectTotals; breakEven: BreakEven; words: Words }) {
  const { t, vi, money, monthYear } = w;
  const short = b.shortfall > 0 ? b.shortfall : Math.max(0, s.cost - s.revenue);
  const pc = s.recoveryPct === null ? null : Math.floor(s.recoveryPct);
  const title = s.cost <= 0
    ? s.revenue > 0 ? t(`${money(s.revenue)} earned, no capital recorded yet`, `Đã thu ${money(s.revenue)}, chưa ghi khoản vốn nào`) : t("No capital put in yet", "Chưa bỏ vốn vào dự án này")
    : b.reachedMonth ? t(`Broke even in ${monthYear(b.reachedMonth)}, ${money(s.profit)} profit so far`, `Hoà vốn từ ${monthYear(b.reachedMonth)}, đang lãi ${money(s.profit)}`)
    : t(`${money(short)} to go before break-even`, `Còn ${money(short)} nữa là hoà vốn`);
  const pace = s.cost <= 0 || b.reachedMonth ? null
    : b.monthsToGo ? t(`At the last ${b.paceMonths} months' pace (${money(b.avgMonthlyProfit)} a month), around ${monthAfter(b.monthsToGo)}`, `Giữ nhịp ${b.paceMonths} tháng gần nhất (${money(b.avgMonthlyProfit)}/tháng) thì khoảng ${monthAfter(b.monthsToGo)}`)
    : t("No profitable month yet to estimate a date from", "Chưa có tháng nào lãi để ước ngày hoà vốn");
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <div className="fs-gauge" role="img" aria-label={t(`${pc ?? 0}% of capital recovered`, `Đã thu hồi ${pc ?? 0}% vốn`)}>
        <Gauge rate={(s.recoveryPct ?? 0) / 100} mark={null} />
        <div><b>{pc === null ? "–" : <>{pc}<small>%</small></>}</b><p className="fs-sub">{t("of capital earned back", "vốn đã thu về")}</p></div>
      </div>
      <div className="fs-gaugeby">
        {pace && <p>{pace}</p>}
        {s.budget !== null && s.budget > 0 && s.budgetUsedPct !== null && <p>{t(`${s.budgetUsedPct}% of the ${money(s.budget)} plan spent`, `Đã chi ${dec(s.budgetUsedPct, true)}% của ${money(s.budget)} dự định`)}</p>}
        {/* Chưa thu đồng nào thì ROI luôn là −100%: đúng nhưng vô nghĩa. */}
        {s.revenue > 0 && s.roiPct !== null && <p>{`ROI ${dec(s.roiPct, vi)}%`}{s.marginPct !== null && t(`, margin ${dec(s.marginPct, false)}%`, `, biên lãi ${dec(s.marginPct, true)}%`)}</p>}
      </div>
      <Trio items={[
        [t(`Put in, ${en(s.costCount, "entry", "entries")}`, `Bỏ vào, ${s.costCount} khoản`), money(s.cost)],
        [t(`Revenue, ${en(s.revenueCount, "entry", "entries")}`, `Thu về, ${s.revenueCount} khoản`), money(s.revenue)],
        [s.profit < 0 ? t("Loss", "Đang lỗ") : t("Profit", "Lãi"), money(Math.abs(s.profit))],
      ]} />
    </GlassCard>
  );
}

/** Vốn và doanh thu cộng dồn: chỗ hai đường cắt nhau là lúc dự án tự trả được vốn. */
export function BreakEvenRoad({ months, breakEven: b, words: w }: { months: ProjectMonth[]; breakEven: BreakEven; words: Words }) {
  const { t, money, full, monthYear } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const n = months.length;
  if (!n) return null;
  const last = months[n - 1], ahead = last.cumRevenue - last.cumCost;
  const title = b.reachedMonth ? t(`Revenue passed capital in ${monthYear(b.reachedMonth)}`, `Doanh thu vượt vốn từ ${monthYear(b.reachedMonth)}`)
    : last.cumRevenue <= 0 ? t("No revenue against the capital yet", "Chưa có doanh thu bù vào vốn")
    : t(`Revenue still trails capital by ${money(-ahead)}`, `Doanh thu còn kém vốn ${money(-ahead)}`);
  const H = 260, base = H - 26, top = 40;
  const max = Math.max(1, ...months.map((m) => Math.max(m.cumCost, m.cumRevenue)));
  const X = (i: number) => (n > 1 ? 18 + (i / (n - 1)) * (W - 36) : W / 2);
  const Y = (v: number) => base - (Math.max(0, v) / max) * (base - top);
  const line = (k: "cumCost" | "cumRevenue") => months.map((m, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(m[k]).toFixed(1)}`).join("");
  const cross = b.reachedMonth ? months.findIndex((m) => m.name === b.reachedMonth) : -1;
  const every = Math.max(1, Math.ceil((n * 40) / Math.max(1, W)));
  const ey = Y(last.cumRevenue), px = Math.min(Math.max(X(n - 1) - 38, 0), Math.max(0, W - 76));
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-sub">{t("Running totals by month", "Cộng dồn theo tháng")}</p>
      <p className="fs-keys">
        <span><i style={{ background: "var(--acc)" }} />{t("Revenue", "Doanh thu")} <b>{money(last.cumRevenue)}</b></span>
        <span><i style={{ background: "var(--rg-1)" }} />{t("Capital", "Vốn")} <b>{money(last.cumCost)}</b></span>
      </p>
      <div className="fs-road" ref={ref}>
        {W > 0 && (
          <svg height={H} role="img" aria-label={title}>
            <defs><linearGradient id="fs-be" x2="0" y2="1"><stop stopColor="var(--acc)" stopOpacity={0.42} /><stop offset="1" stopColor="var(--acc)" stopOpacity={0} /></linearGradient></defs>
            <path d={`${line("cumRevenue")}L${X(n - 1)} ${base}L${X(0)} ${base}Z`} fill="url(#fs-be)" />
            {cross >= 0 && <line x1={X(cross)} x2={X(cross)} y1={34} y2={base} stroke="var(--label3)" strokeWidth={1.5} strokeDasharray="2 5" strokeLinecap="round" />}
            <path d={line("cumCost")} fill="none" stroke="var(--rg-1)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" strokeDasharray="1 7" />
            <path d={line("cumRevenue")} fill="none" stroke="var(--acc)" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={X(n - 1)} cy={Y(last.cumCost)} r={5} fill="var(--rg-1)" stroke="var(--vp-bg)" strokeWidth={2.5} />
            <circle cx={X(n - 1)} cy={ey} r={6.5} fill="var(--acc)" stroke="var(--vp-bg)" strokeWidth={3} />
            <rect x={px} y={Math.max(ey - 42, 0)} width={76} height={28} rx={14} fill="var(--acc)" />
            <text x={px + 38} y={Math.max(ey - 42, 0) + 19} textAnchor="middle" style={{ fill: "var(--acc-ink)", fontWeight: 600 }}>{signed(ahead, money)}</text>
            {months.map((m, i) => (n - 1 - i) % every === 0 && <text key={m.name} x={X(i)} y={H - 4} textAnchor="middle">{w.monthShort(m.name)}</text>)}
            {months.map((m, i) => (
              <rect key={m.name} x={n > 1 ? X(i - 0.5) : 0} y={0} width={n > 1 ? (W - 36) / (n - 1) : W} height={H} fill="transparent"
                {...tip(tipOf(monthYear(m.name), `${t("Revenue", "Doanh thu")}: ${full(m.cumRevenue)}`, `${t("Capital", "Vốn")}: ${full(m.cumCost)}`, `${m.cumProfit < 0 ? t("Behind", "Còn thiếu") : t("Ahead", "Đã vượt")}: ${full(Math.abs(m.cumProfit))}`))} />
            ))}
          </svg>
        )}
      </div>
      {layer}
    </GlassCard>
  );
}

const HALF = 104;
/** Soi gương: doanh thu mọc lên, chi phí mọc xuống, viên ở giữa là lãi lỗ của tháng. */
export function MirrorMonths({ months, words: w }: { months: ProjectMonth[]; words: Words }) {
  const { t, money, full, monthYear } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const live = months.filter((m) => m.cost !== 0 || m.revenue !== 0);
  if (!live.length) return null;
  const good = live.filter((m) => m.profit > 0).length;
  const last = months[months.length - 1];
  const title = good === 0 ? t(`None of the ${en(live.length, "active month")} made a profit yet`, `Chưa tháng nào lãi trong ${live.length} tháng có thu chi`)
    : t(`Profit in ${good} of ${live.length} active months`, `Có lãi ${good}/${live.length} tháng có thu chi`);
  const max = Math.max(1, ...months.map((m) => Math.max(m.cost, m.revenue)));
  const gap = months.length > 14 ? 3 : 6;
  const col = W > 0 ? (W - gap * (months.length - 1)) / months.length : 0;
  const roomy = col >= 50;
  const h = (v: number) => (v > 0 ? Math.max(8, (v / max) * HALF) : 0);
  return (
    <GlassCard className="fs-w12">
      <div className="fs-hd">
        <h2 className="fs-h">{title}</h2>
        <p className="fs-keys"><span><i style={{ background: "var(--acc)" }} />{t("Revenue, up", "Doanh thu, mọc lên")}</span><span><i style={{ background: "var(--rg-1)" }} />{t("Cost, down", "Chi phí, mọc xuống")}</span></p>
      </div>
      <p className="fs-sub">
        {last.cost !== 0 || last.revenue !== 0 ? t(`${monthYear(last.name)}: ${last.profit >= 0 ? "profit" : "loss"} ${money(Math.abs(last.profit))}. The pill is each month's result.`, `Tháng ${monthYear(last.name)} ${last.profit >= 0 ? "lãi" : "lỗ"} ${money(Math.abs(last.profit))}. Viên ở giữa là kết quả của tháng.`)
          : t(`Nothing yet in ${monthYear(last.name)}. The pill is each month's result.`, `Tháng ${monthYear(last.name)} chưa phát sinh. Viên ở giữa là kết quả của tháng.`)}
      </p>
      <div className="fs-mirror" ref={ref} style={{ gap }} role="img" aria-label={months.map((m) => `${monthYear(m.name)} ${signed(m.profit, money)}`).join(", ")}>
        {W > 0 && months.map((m) => (
          <div key={m.name} {...tip(tipOf(monthYear(m.name), `${t("Revenue", "Doanh thu")}: ${full(m.revenue)}`, `${t("Cost", "Chi phí")}: ${full(m.cost)}`, `${m.profit < 0 ? t("Loss", "Lỗ") : t("Profit", "Lãi")}: ${full(Math.abs(m.profit))}`))}>
            <span className="up" style={{ height: HALF }}><i style={{ height: h(m.revenue), borderRadius: Math.min(15, col / 2) }} /></span>
            <span className={`v ${m.profit < 0 ? "neg" : ""}`}>{roomy ? (m.cost || m.revenue ? signed(m.profit, money) : "0") : ""}</span>
            <span className="dn" style={{ height: HALF }}><i style={{ height: h(m.cost), borderRadius: Math.min(15, col / 2) }} /></span>
            <span className="x">{col >= 26 ? w.monthShort(m.name) : Number(m.name.slice(5))}</span>
          </div>
        ))}
      </div>
      <NumberTable words={w} head={[t("Month", "Tháng"), t("Revenue", "Doanh thu"), t("Cost", "Chi phí"), t("Result", "Lãi / lỗ")]} rows={months.map((m) => [monthYear(m.name), money(m.revenue), money(m.cost), signed(m.profit, money)])} />
      {layer}
    </GlassCard>
  );
}

/** Màu đi theo nhóm chi phí, theo thứ tự cố định của COST_CATEGORIES. */
const COST_LOOK: Record<string, { slot: number; icon: LucideIcon }> = {
  RAW_MATERIAL: { slot: 2, icon: Package }, MACHINERY: { slot: 1, icon: Cog }, TESTING: { slot: 4, icon: FlaskConical }, LABOR: { slot: 3, icon: Users }, OVERHEAD: { slot: 5, icon: Zap },
};
const costLook = (code: string | undefined): Look => ({ ...(COST_LOOK[code ?? ""] ?? { slot: 5, icon: Layers }), shade: 100, letter: "" });
const REVENUE_LOOK: Look = { slot: 6, shade: 100, icon: HandCoins, letter: "" };
const spentOn = (c: CogsData, code: string) => (c.wip[code] ?? 0) + (c.cogs[code] ?? 0);

/** Trăm chấm chi phí, chia theo năm nhóm. */
export function CostMix({ cogs, words: w }: { cogs: CogsData; words: Words }) {
  const { t, money, full } = w;
  const rows = COST_CATEGORIES.map((c) => ({ code: c.code as string, name: t(c.en, c.vi), v: spentOn(cogs, c.code) }));
  const sum = rows.reduce((a, r) => a + Math.max(0, r.v), 0);
  const top = rows.reduce((a, r) => (r.v > a.v ? r : a), rows[0]);
  const share = (v: number) => (sum > 0 ? Math.round((Math.max(0, v) / sum) * 100) : 0);
  const dots: string[] = [];
  let run = 0;
  if (sum > 0) for (const r of rows) {
    run += Math.max(0, r.v);
    while (dots.length < Math.round((run / sum) * 100)) dots.push(r.code);
  }
  return (
    <GlassCard className="fs-w6">
      <h2 className="fs-h">{sum > 0 ? t(`${top.name} takes ${share(top.v)}% of the cost`, `${top.name} chiếm ${share(top.v)}% chi phí`) : t("No cost recorded yet", "Chưa ghi khoản chi phí nào")}</h2>
      {sum > 0 && (
        <>
          <p className="fs-sub">{t("Each dot is 1% of the cost.", "Mỗi chấm là 1% chi phí.")}</p>
          <div className="fs-dots" role="img" aria-label={rows.map((r) => `${r.name} ${share(r.v)}%`).join(", ")}>{dots.map((c, i) => <i key={i} style={{ background: paint(costLook(c)) }} />)}</div>
        </>
      )}
      <ul className="fs-rows">
        {rows.map((r) => (
          <li key={r.code}>
            <div className={`fs-row tx ${r.v ? "" : "lo"}`} style={lookStyle(costLook(r.code))}>
              <Tile look={costLook(r.code)} />
              <span className="a"><b>{r.name}</b><span>{r.v !== 0 ? t(`${money(cogs.wip[r.code] ?? 0)} in progress, ${money(cogs.cogs[r.code] ?? 0)} moved to COGS`, `Dở dang ${money(cogs.wip[r.code] ?? 0)}, giá vốn ${money(cogs.cogs[r.code] ?? 0)}`) : t("Nothing yet", "Chưa có")}</span></span>
              <span className="z"><b>{full(r.v)}</b><span>{share(r.v)}%</span></span>
            </div>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

/** Giá thành và giá vốn: phần đã kết chuyển, lãi gộp, ngân sách dự toán, sổ cái có khớp không. */
export function CogsCard({ cogs: c, words: w, onTransfer, onEditBudget }: { cogs: CogsData; words: Words; onTransfer: () => void; onEditBudget: () => void }) {
  const { t, money } = w;
  const moved = c.totalCost > 0 ? c.totalCogs / c.totalCost : 0;
  // Lãi gộp = doanh thu trừ giá vốn ĐÃ KẾT CHUYỂN. Chưa kết chuyển đồng nào thì phép trừ ra
  // "biên 100%", cạnh khối Lãi nói chuyện khác hẳn, nên để trống và chỉ việc cần làm.
  const waiting = c.revenue > 0 && c.totalCogs <= 0 && c.totalWip > 0;
  const margin = c.revenue > 0 ? Math.round((c.grossProfit / c.revenue) * 1000) / 10 : null;
  const used = c.budget ? c.totalCost / c.budget : null;
  const pc = Math.round(moved * 100);
  return (
    <GlassCard className="fs-w6 fs-item">
      <div className="fs-hd">
        <h2 className="fs-h">{c.totalCost <= 0 ? t("Cost of goods sold", "Giá thành và giá vốn") : c.totalWip <= 0 ? t("All cost moved to COGS", "Đã kết chuyển hết sang giá vốn") : t(`${money(c.totalWip)} still in progress`, `Còn ${money(c.totalWip)} dở dang`)}</h2>
        <button type="button" onClick={onTransfer} disabled={c.totalWip <= 0 && c.totalCogs <= 0} className="c-btn c-btn-secondary c-btn-sm min-h-11"><ArrowRightLeft size={15} /> {t("Move to COGS", "Kết chuyển giá vốn")}</button>
      </div>
      <p className="fs-sub">{t("Costs build up as work in progress. When you deliver, move that part to cost of goods sold.", "Chi phí dồn vào dở dang trong lúc làm. Khi giao hàng thì kết chuyển phần tương ứng sang giá vốn.")}</p>
      <Barcode part={moved} label={t(`${pc}% moved to COGS`, `Đã kết chuyển ${pc}%`)} />
      <div className="fs-codel"><span>{t("Moved to COGS", "Đã sang giá vốn")} <b>{money(c.totalCogs)}</b></span><span>{t("of", "trên")} {money(c.totalCost)}</span></div>
      {c.budget && used !== null && c.variance !== null ? (
        <>
          <Barcode part={used} over tone="var(--rg-1)" label={t(`${Math.round(used * 100)}% of the plan spent`, `Đã chi ${Math.round(used * 100)}% dự toán`)} />
          <div className="fs-codel">
            <span>{t("Plan", "Dự toán")} {money(c.budget)}, {t("spent", "đã chi")} <b>{Math.round(used * 100)}%</b></span>
            <span>{c.status === "ON_BUDGET" ? t("On budget", "Đúng ngân sách") : c.variance >= 0 ? t(`${money(c.variance)} left`, `còn ${money(c.variance)}`) : <b style={{ color: "var(--bad-t)" }}>{t(`${money(-c.variance)} over`, `vượt ${money(-c.variance)}`)}</b>}</span>
          </div>
        </>
      ) : <button type="button" onClick={onEditBudget} className="fs-order">{t("Set a budget to compare against", "Đặt ngân sách dự toán để so với thực tế")}</button>}
      <ul className="fs-rows">
        {Object.entries(CLASSIFICATIONS).map(([key, k]) => {
          const v = k.codes.reduce((a, code) => a + spentOn(c, code), 0);
          return (
            <li key={key}>
              <div className="fs-row tx two">
                <span className="a"><b>{t(k.en, k.vi)}</b><span>{k.codes.map((code) => { const cat = costCategoryOf(code); return cat ? t(cat.en, cat.vi) : code; }).join(", ")}</span></span>
                <span className="z"><b>{money(v)}</b><span>{c.totalCost > 0 ? Math.round((v / c.totalCost) * 100) : 0}%</span></span>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="fs-sum">
        <span>{!waiting && c.grossProfit < 0 ? t("Gross loss", "Lỗ gộp") : t("Gross profit", "Lợi nhuận gộp")}{!waiting && margin !== null && t(`, margin ${dec(margin, false)}%`, `, biên ${dec(margin, true)}%`)}</span>
        {waiting ? <span>{t("shows after a move to COGS", "có sau khi kết chuyển giá vốn")}</span> : margin === null ? <span>{t("no revenue yet", "chưa có doanh thu")}</span> : <b style={c.grossProfit < 0 ? { color: "var(--bad-t)" } : undefined}>{money(c.grossProfit).replace("-", "−")}</b>}
      </div>
      {/* Lệch là có đường ghi giao dịch nào đó quên ghi sổ: nói ra thay vì để hai con số khác nhau nằm im. */}
      <p className="fs-sub fs-gap" style={{ display: "flex", gap: 6, ...(c.reconciled ? {} : { color: "var(--bad-t)", fontWeight: 600 }) }}>
        {c.reconciled ? <CheckCircle2 size={16} aria-hidden /> : <AlertCircle size={16} aria-hidden />}
        {c.reconciled ? t("Ledger matches the allocations", "Sổ cái khớp với phân bổ") : t("Ledger does not match the allocations, please check", "Sổ cái lệch với phân bổ, cần kiểm tra lại")}
      </p>
    </GlassCard>
  );
}

const RANK_SHADES = [100, 74, 54, 40, 30];
/** Danh sách xếp hạng có vòng phần trăm: khách mang doanh thu về, hoặc món mua nhiều nhất. */
export function RankCard({ title, note, rows, slot, words: w, empty, className }: { title: string; note: string; rows: { key: string; name: string; sub: string; amount: number }[]; slot: number; words: Words; empty?: string; className: string }) {
  const sum = rows.reduce((a, r) => a + Math.max(0, r.amount), 0);
  const C = 2 * Math.PI * 13;
  return (
    <GlassCard className={className}>
      <h2 className="fs-h">{title}</h2>
      <p className="fs-sub">{rows.length ? note : empty}</p>
      <ul className="fs-rows">
        {[...rows].sort((a, b) => b.amount - a.amount).map((r, i) => {
          const look: Look = { slot, shade: RANK_SHADES[Math.min(i, 4)], icon: null, letter: (r.name.trim()[0] ?? "?").toUpperCase() };
          const f = sum > 0 ? Math.max(0, r.amount) / sum : 0;
          return (
            <li key={r.key}>
              <div className="fs-row tx" style={lookStyle(look)}>
                <Tile look={look} />
                <span className="a"><b title={r.name}>{r.name}</b><span>{r.sub}</span></span>
                <span className="pr">
                  <svg viewBox="0 0 32 32" aria-hidden><circle className="trk" cx={16} cy={16} r={13} fill="none" strokeWidth={5} />{f > 0 && <circle cx={16} cy={16} r={13} fill="none" stroke={paint(look)} strokeWidth={5} strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 16 16)" />}</svg>
                  <span><b>{w.money(r.amount)}</b><span>{Math.round(f * 100)}%</span></span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

export interface ProjectTx {
  id: string; date: string; type: string; supplier: string; totalAmount: number; notes: string | null; items: { productName: string }[];
  projectAmount: number; projectPercentage: number; costCategories: string[];
}
export function ProjectEntries<T extends ProjectTx>({ list, words: w, onEdit, onUnlink }: { list: T[]; words: Words; onEdit: (tx: T) => void; onUnlink: (id: string) => void }) {
  const { t, full } = w;
  return (
    <GlassCard className="fs-w12">
      <h2 className="fs-h">{t(`${en(list.length, "entry", "entries")} in this project`, `${list.length} giao dịch của dự án`)}</h2>
      <p className="fs-sub">{t("Tap one to edit. They also stay in Expense and Income.", "Chạm để sửa. Các khoản này vẫn nằm trong Chi tiêu và Thu nhập chung.")}</p>
      <ul className="fs-rows">
        {list.map((tx) => {
          const income = tx.type === "Income", refund = tx.type === "Refund";
          const look = income ? REVENUE_LOOK : costLook(tx.costCategories[0]);
          const kind = income ? t("revenue", "doanh thu") : tx.costCategories.map((c) => { const cat = costCategoryOf(c); return cat ? t(cat.en, cat.vi) : c; }).join(" + ");
          const extra = tx.items.map((i) => i.productName).filter(Boolean).join(", ") || tx.notes;
          return (
            <li key={tx.id} className="fs-pair">
              <button type="button" className="fs-row tx" style={lookStyle(look)} onClick={() => onEdit(tx)}>
                <Tile look={look} />
                <span className="a">
                  <b title={tx.supplier}>{tx.supplier}</b>
                  <span>{[dmy(tx.date), kind, refund && t("refund", "hoàn tiền"), tx.projectPercentage < 100 && t(`${tx.projectPercentage}% of ${full(tx.totalAmount)}`, `${dec(tx.projectPercentage, true)}% của ${full(tx.totalAmount)}`), extra].filter(Boolean).join(", ")}</span>
                </span>
                <span className="z"><b style={income || refund ? { color: "var(--good-t)" } : undefined}>{income || refund ? "+" : "−"}{full(tx.projectAmount)}</b></span>
              </button>
              <button type="button" className="fs-un" onClick={() => onUnlink(tx.id)} aria-label={t(`Remove ${tx.supplier} from the project`, `Gỡ ${tx.supplier} khỏi dự án`)} title={t("Remove from project (keeps the transaction)", "Gỡ khỏi dự án (giao dịch vẫn còn trong sổ)")}><Unlink size={16} /></button>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

/** Sổ cái chỉ ghi thêm. */
export function LedgerList({ ledger, count, words: w }: { ledger: LedgerView[]; count: number; words: Words }) {
  const { t, full } = w;
  const KIND: Record<string, string> = { POSTING: t("Posted", "Ghi nhận"), REVERSAL: t("Reversal", "Bút toán đảo"), COGS_TRANSFER: t("Moved to COGS", "Kết chuyển") };
  const BUCKET: Record<string, string> = { WIP: t("in progress", "dở dang"), COGS: t("COGS", "giá vốn"), REVENUE: t("revenue", "doanh thu") };
  return (
    <GlassCard>
      <ul className="fs-rows" style={{ marginTop: 0 }}>
        {ledger.map((e) => {
          const cat = costCategoryOf(e.costCategory);
          const look = cat ? costLook(e.costCategory) : REVENUE_LOOK;
          return (
            <li key={e.id}>
              <div className="fs-row tx" style={lookStyle(look)}>
                <Tile look={look} />
                <span className="a"><b>{cat ? t(cat.en, cat.vi) : t("Revenue", "Doanh thu")}{cat && `, ${BUCKET[e.bucket] ?? e.bucket}`}</b><span>{[KIND[e.kind] ?? e.kind, dmy(e.postingDate), e.note].filter(Boolean).join(", ")}</span></span>
                <span className="z"><b>{e.entryType === "CREDIT" ? t("Cr", "Có") : t("Dr", "Nợ")} {full(e.amount)}</b><span>{t("running", "luỹ kế")} {full(e.runningTotalCost)}</span></span>
              </div>
            </li>
          );
        })}
      </ul>
      {count > ledger.length && <p className="fs-sub fs-gap">{t(`Showing the latest ${ledger.length} of ${count}.`, `Đang hiện ${ledger.length} bút toán gần nhất trên ${count}.`)}</p>}
    </GlassCard>
  );
}

export function ProjectHead({ name, status, note, action, children, words }: { name: string; status: string; note: string; action: ReactNode; children: ReactNode; words: Words }) {
  return (
    <GlassCard className="fs-w12 fs-item">
      <div className="fs-hd">
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <h2 className="fs-h">{name}</h2>
          <p className="fs-sub">{capital(status)}{note && `, ${note}`}</p>
        </div>
        <div className="fs-acts" style={{ marginTop: 0 }} aria-label={words.t("Project actions", "Thao tác dự án")} role="group">{children}{action}</div>
      </div>
    </GlassCard>
  );
}
