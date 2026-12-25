"use client";

import { useId, type ReactNode } from "react";
import { Landmark, Pencil, Trash2 } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { dmy } from "@/lib/dayNav";
import { en } from "@/lib/plural";
import { lookStyle, paint, Tile, type Look } from "./look";
import { Barcode, Gauge, Trio } from "./parts";
import NumberTable from "./NumberTable";
import Pills from "./Pills";
import { tipOf, useTip } from "./tip";
import { capital, useWidth, type Words } from "./words";

/**
 * Tab Nợ, đọc từ lịch trả nợ (`api/finance/debts/analysis`). Thứ tự theo câu người ta
 * hỏi: bao giờ hết nợ, dư nợ đi xuống thế nào, sắp phải trả gì, có trả đúng lịch không.
 */

type Series = Record<string, string | number>;
export interface LoanFigures {
  id: string; name: string; type: string; status: string; principal: number; remaining: number; monthlyPayment: number; interestRate: number;
  colourIndex: number; paidPeriods: number; totalPeriods: number; interestLeft: number; payoffDate: string | null;
  nextDue: { period: number; dueDate: string; payment: number; principal: number; interest: number } | null;
  paidPct: number;
}
export interface DebtAnalysis {
  hasData: boolean; nowMonth: string; months: string[]; balanceSeries: Series[]; balanceKeys: string[];
  principalVsInterest: { name: string; principal: number; interest: number; total: number; share: number }[];
  next12: Series[];
  actualVsPlan: { name: string; planned: number; actual: number }[];
  debts: LoanFigures[];
  totals: {
    outstanding: number; principalTotal: number; principalPaid: number; interestPaid: number; interestLeft: number; totalLeft: number;
    monthlyPayment: number; payoffDate: string | null; weightedRate: number; activeCount: number; settledCount: number;
  };
}

/** Mỗi khoản vay một màu cố định theo thứ tự API gán; khoản thứ năm trở đi là "Khác". */
/** Phần gốc là màu mực nhạt, để không lẫn với màu của một khoản vay. */
const PRINCIPAL = "color-mix(in srgb, var(--acc) 30%, var(--fs-mix))";
const LOAN_SLOTS = [2, 1, 3, 4, 5];
export const loanLook = (i: number | undefined): Look => ({ slot: LOAN_SLOTS[i ?? 4] ?? 5, shade: 100, icon: Landmark, letter: "" });
const num = (v: unknown) => Number(v) || 0;
const namesOf = (d: DebtAnalysis, w: Words) => (id: string) => d.debts.find((x) => x.id === id)?.name ?? w.t("Other loans", "Khoản khác");
const colourOf = (d: DebtAnalysis) => (id: string) => paint(loanLook(d.debts.find((x) => x.id === id)?.colourIndex));

/** Năm chỉ ghi ở tháng 1 và ở cột đầu, trừ khi cột ngay sau đã là tháng 1: hai năm sẽ dính nhau. */
const yearUnder = (months: string[], i: number) => (months[i].endsWith("-01") || (i === 0 && !months[1]?.endsWith("-01"))) && <small>{months[i].slice(0, 4)}</small>;

function LoanKeys({ data, words }: { data: DebtAnalysis; words: Words }) {
  if (data.balanceKeys.length < 2) return null;
  const name = namesOf(data, words), colour = colourOf(data);
  return <p className="fs-keys">{data.balanceKeys.map((k) => <span key={k}><i style={{ background: colour(k) }} />{name(k)}</span>)}</p>;
}

export function DebtHero({ data, words: w }: { data: DebtAnalysis; words: Words }) {
  const { t, vi, money, monthYear } = w;
  const s = data.totals;
  const dec = (n: number, d: number) => (vi ? n.toFixed(d).replace(".", ",") : n.toFixed(d));
  const end = s.payoffDate?.slice(0, 7) ?? null;
  // Đếm theo LỊCH, từ tháng này tới tháng hết nợ. Đếm số kỳ chưa trả thì mỗi kỳ cũ quên
  // đánh dấu lại cộng thêm một tháng, và câu tự cãi nhau ("05/2027, còn 2,5 năm").
  const left = end ? Math.max(0, (Number(end.slice(0, 4)) - Number(data.nowMonth.slice(0, 4))) * 12 + Number(end.slice(5)) - Number(data.nowMonth.slice(5))) : 0;
  const time = left === 0 ? t("due now", "đã tới hạn") : left < 24 ? t(`${en(left, "month")} to go`, `còn ${left} tháng`) : t(`about ${dec(left / 12, 1)} years to go`, `còn khoảng ${dec(left / 12, 1)} năm`);
  const paid = s.principalTotal > 0 ? s.principalPaid / s.principalTotal : 0;
  const interest = s.interestPaid + s.interestLeft;
  const title = s.activeCount === 0 ? t("Every loan is paid off", "Đã trả xong mọi khoản nợ")
    : end ? t(`Debt-free in ${monthYear(end)}, ${time}`, `Hết nợ vào ${monthYear(end)}, ${time}`)
    : t(`${money(s.outstanding)} still owed`, `Còn nợ ${money(s.outstanding)}`);
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <div className="fs-gauge" role="img" aria-label={t(`${Math.round(paid * 100)}% of principal repaid`, `Đã trả ${Math.round(paid * 100)}% gốc`)}>
        <Gauge rate={paid} mark={null} />
        <div><b>{Math.round(paid * 100)}<small>%</small></b><p className="fs-sub">{t(`of the ${money(s.principalTotal)} borrowed is repaid`, `của ${money(s.principalTotal)} gốc đã trả`)}</p></div>
      </div>
      <div className="fs-gaugeby">
        <p>{t(`${money(s.outstanding)} principal and ${money(s.interestLeft)} interest still to pay`, `Còn ${money(s.outstanding)} gốc và ${money(s.interestLeft)} lãi`)}</p>
        <p>{t(`${en(s.activeCount, "active loan")}, ${dec(s.weightedRate, 2)}% a year on average`, `${s.activeCount} khoản đang trả, lãi bình quân ${dec(s.weightedRate, 2)}%/năm`)}</p>
      </div>
      <Trio items={[
        [t("Still to pay", "Còn phải trả"), money(s.totalLeft)],
        [t("Every month", "Mỗi tháng"), money(s.monthlyPayment)],
        [t("Lifetime interest", "Lãi cả đời vay"), <>{money(interest)}{s.principalTotal > 0 && <small className="fs-sub" style={{ marginTop: 0 }}>{Math.round((interest / s.principalTotal) * 100)}%</small>}</>],
      ]} />
    </GlassCard>
  );
}

/** Dư nợ từng khoản xếp lớp, từ kỳ đầu tới ngày hết nợ. Quá khứ tô đặc, tương lai gạch chéo. */
export function DebtRoad({ data, words: w }: { data: DebtAnalysis; words: Words }) {
  const { t, money, full, monthYear } = w;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const rows = data.balanceSeries, keys = data.balanceKeys;
  const name = namesOf(data, w), colour = colourOf(data);
  const n = rows.length;
  const at = rows.findIndex((r) => r.name === data.nowMonth);
  const total = (i: number) => num(rows[i]?.total);
  const half = at >= 0 && total(at) > 0 ? rows.findIndex((r, i) => i > at && num(r.total) <= total(at) / 2) : -1;
  const title = half > 0 ? t(`The debt halves by ${monthYear(String(rows[half].name))}`, `Đến ${monthYear(String(rows[half].name))} thì dư nợ còn một nửa`)
    : t(`${money(data.totals.outstanding)} still owed`, `Còn nợ ${money(data.totals.outstanding)}`);
  const H = 250, base = H - 26, top = 44;
  const max = Math.max(1, ...rows.map((r) => num(r.total)));
  const X = (i: number) => (n > 1 ? 2 + (i / (n - 1)) * (W - 4) : W / 2);
  const Y = (v: number) => base - (v / max) * (base - top);
  const stack = keys.map((k, j) => {
    const lo = rows.map((r) => keys.slice(0, j).reduce((a, x) => a + num(r[x]), 0));
    const hi = rows.map((r, i) => lo[i] + num(r[k]));
    const fwd = hi.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
    const back = lo.map((v, i) => `L${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).reverse().join("");
    return { k, area: `${fwd}${back}Z`, edge: fwd };
  });
  const cut = at >= 0 ? X(at) : 0;
  // Nhãn năm ở tháng 1, bỏ bớt khi các năm sát nhau.
  const years = rows.map((r, i) => ({ y: String(r.name).slice(0, 4), i })).filter((r, i) => String(rows[i].name).endsWith("-01"));
  const every = Math.max(1, Math.ceil((years.length * 46) / Math.max(1, W)));
  const bx = Math.min(Math.max(cut - 38, 0), Math.max(0, W - 76));
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-sub">{t("Balance after each payment on the current schedule. Hatched: still ahead.", "Dư nợ sau mỗi kỳ, theo lịch hiện tại. Phần gạch chéo là chưa tới.")}</p>
      <LoanKeys data={data} words={w} />
      <div className="fs-road" ref={ref}>
        {W > 0 && n > 0 && (
          <svg height={H} role="img" aria-label={title}>
            <defs>
              <clipPath id={`${uid}a`}><rect x={0} y={0} width={cut} height={H} /></clipPath>
              <clipPath id={`${uid}b`}><rect x={cut} y={0} width={Math.max(0, W - cut)} height={H} /></clipPath>
              {keys.map((k, i) => (
                <pattern key={k} id={`${uid}p${i}`} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={8} height={8} fill={colour(k)} opacity={0.22} /><rect width={2} height={8} fill={colour(k)} opacity={0.55} />
                </pattern>
              ))}
            </defs>
            {stack.map((s, i) => (
              <g key={s.k}>
                <path d={s.area} fill={colour(s.k)} opacity={0.82} clipPath={`url(#${uid}a)`} />
                <path d={s.area} fill={`url(#${uid}p${i})`} clipPath={`url(#${uid}b)`} />
                <path d={s.edge} fill="none" stroke={colour(s.k)} strokeWidth={2.5} strokeLinejoin="round" />
              </g>
            ))}
            {at >= 0 && (
              <>
                <line x1={cut} x2={cut} y1={34} y2={base} stroke="var(--acc)" strokeWidth={1.5} />
                <circle cx={cut} cy={Y(total(at))} r={6} fill="var(--acc)" stroke="var(--vp-bg)" strokeWidth={3} />
                <rect x={bx} y={2} width={76} height={28} rx={14} fill="var(--acc)" />
                <text x={bx + 38} y={21} textAnchor="middle" style={{ fill: "var(--acc-ink)", fontWeight: 600 }}>{money(total(at))}</text>
              </>
            )}
            {years.filter((_, i) => i % every === 0).map((y) => <text key={y.y} x={Math.min(Math.max(X(y.i), 16), W - 16)} y={H - 4} textAnchor="middle">{y.y}</text>)}
            {rows.map((r, i) => (
              <rect key={String(r.name)} x={X(i - 0.5)} y={0} width={n > 1 ? W / (n - 1) : W} height={H} fill="transparent"
                {...tip(tipOf(monthYear(String(r.name)), full(num(r.total)), ...(keys.length > 1 ? keys.map((k) => num(r[k]) > 0 && `${name(k)}: ${money(num(r[k]))}`) : [])))} />
            ))}
          </svg>
        )}
      </div>
      {layer}
    </GlassCard>
  );
}

/** Mười hai tháng tới, mỗi cột chia theo khoản vay. */
export function NextPayments({ data, words: w, className }: { data: DebtAnalysis; words: Words; className: string }) {
  const { t, money, full } = w;
  const name = namesOf(data, w), colour = colourOf(data);
  const list = data.next12.map((r) => ({ m: String(r.name), v: num(r.total), r }));
  const sum = list.reduce((a, x) => a + x.v, 0);
  const peak = list.reduce((a, x) => (x.v > a.v ? x : a), list[0]);
  const title = !sum ? t("Nothing scheduled in the next 12 months", "12 tháng tới không có kỳ nào phải trả")
    : peak.v > (sum / list.length) * 1.15 ? t(`${capital(w.month(peak.m))} asks for the most, ${money(peak.v)}`, `${capital(w.month(peak.m))} phải trả nhiều nhất, ${money(peak.v)}`)
    : t(`The next ${en(list.length, "month")} need ${money(sum)}`, `${list.length} tháng tới cần ${money(sum)}`);
  return (
    <GlassCard className={className}>
      <h2 className="fs-h">{title}</h2>
      {sum > 0 && (
        <>
          <p className="fs-sub">{t(`About ${money(sum / list.length)} a month over ${en(list.length, "month")}`, `Trung bình ${money(sum / list.length)} mỗi tháng trong ${list.length} tháng`)}</p>
          <LoanKeys data={data} words={w} />
          <Pills
            height={180} label={title}
            data={list.map((x, i) => ({
              key: x.m, value: x.v, label: money(x.v), on: x.m === peak.m,
              x: <>{w.monthShort(x.m)}{yearUnder(list.map((l) => l.m), i)}</>,
              layers: data.balanceKeys.map((k) => ({ value: num(x.r[k]), color: colour(k) })),
              tip: tipOf(w.monthYear(x.m), full(x.v), ...data.balanceKeys.map((k) => num(x.r[k]) > 0 && `${name(k)}: ${full(num(x.r[k]))}`)),
              aria: `${w.monthYear(x.m)}: ${full(x.v)}`,
            }))}
          />
        </>
      )}
    </GlassCard>
  );
}

/** Mỗi năm: phần lãi nằm sát đáy để so được chiều cao qua các năm. */
export function InterestByYear({ data, words: w }: { data: DebtAnalysis; words: Words }) {
  const { t, money, full } = w;
  const list = data.principalVsInterest;
  if (!list.length) return null;
  const year = data.nowMonth.slice(0, 4);
  const now = list.find((r) => r.name === year);
  const under = list.find((r) => r.name >= year && r.total > 0 && r.share < 50);
  const title = !now || now.total <= 0 ? t("Principal and interest, year by year", "Gốc và lãi từng năm")
    : now.share >= 50 && under ? t(`${now.share}% of this year's payments is interest, under half only from ${under.name}`, `${now.share}% tiền trả năm nay là lãi, tới ${under.name} mới dưới một nửa`)
    : t(`${now.share}% of this year's payments is interest`, `${now.share}% tiền trả năm nay là lãi`);
  const every = Math.max(1, Math.ceil(list.length / 9));
  return (
    <GlassCard className="fs-w6">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-keys"><span><i style={{ background: "var(--acc)" }} />{t("Interest", "Lãi")}</span><span><i style={{ background: PRINCIPAL }} />{t("Principal", "Gốc")}</span></p>
      <Pills
        height={180} label={title}
        data={list.map((r, i) => ({
          key: r.name, value: r.total, label: `${r.share}%`, on: r.name === year,
          x: i % every === 0 || list.length <= 9 ? r.name : "",
          layers: [{ value: r.interest, color: "var(--acc)" }, { value: r.principal, color: PRINCIPAL }],
          tip: tipOf(r.name, `${t("Interest", "Lãi")}: ${full(r.interest)}`, `${t("Principal", "Gốc")}: ${full(r.principal)}`, t(`${r.share}% is interest`, `Lãi chiếm ${r.share}%`)),
          aria: `${r.name}: ${full(r.total)}`,
        }))}
      />
      <NumberTable words={w} head={[t("Year", "Năm"), t("Interest", "Lãi"), t("Principal", "Gốc"), t("Interest share", "Phần lãi")]} rows={list.map((r) => [r.name, money(r.interest), money(r.principal), `${r.share}%`])} />
    </GlassCard>
  );
}

/** Lệch quá 1% mới tính là thiếu, để bỏ qua chênh lệch làm tròn của ngân hàng. */
const isShort = (r: { planned: number; actual: number }) => r.planned > 0 && r.actual < r.planned * 0.99;

/** Cột là tiền đã ghi trả, vạch ngang là lịch yêu cầu. */
export function PaidOnTime({ data, words: w }: { data: DebtAnalysis; words: Words }) {
  const { t, money, full } = w;
  const list = data.actualVsPlan;
  if (!list.length) return null;
  const due = list.filter((r) => r.planned > 0), short = due.filter(isShort);
  const gap = short.reduce((a, r) => a + r.planned - r.actual, 0);
  const none = list.every((r) => r.actual === 0);
  const title = !due.length ? t("No payments were due in the last 12 months", "12 tháng qua chưa có kỳ nào đến hạn")
    : none ? t(`No payment recorded for ${en(due.length, "month")} that were due`, `Chưa ghi khoản trả nợ nào cho ${due.length} tháng đến hạn`)
    : !short.length ? t(`Paid in full in all ${en(due.length, "month")}`, `Trả đủ cả ${due.length} tháng đến hạn`)
    : t(`Short in ${short.length} of ${due.length} months, by ${money(gap)}`, `Trả thiếu ${short.length}/${due.length} tháng, hụt ${money(gap)}`);
  const last = list[list.length - 1];
  return (
    <GlassCard className="fs-w6">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-sub">{t("Payments recorded each month. The line on each column is what the schedule asked for.", "Khoản trả đã ghi từng tháng. Vạch ngang trên mỗi cột là số phải trả theo lịch.")}</p>
      <Pills
        height={180} label={title}
        data={list.map((r, i) => ({
          key: r.name, value: r.actual, mark: r.planned, label: r.planned > 0 || r.actual > 0 ? money(r.actual) : "", on: r === last,
          x: <>{w.monthShort(r.name)}{yearUnder(list.map((l) => l.name), i)}</>,
          tip: tipOf(w.monthYear(r.name), `${t("Paid", "Đã trả")}: ${full(r.actual)}`, `${t("Scheduled", "Theo lịch")}: ${full(r.planned)}`, isShort(r) && `${t("Short", "Thiếu")}: ${full(r.planned - r.actual)}`),
          aria: `${w.monthYear(r.name)}: ${full(r.actual)} / ${full(r.planned)}`,
        }))}
      />
      <NumberTable words={w} head={[t("Month", "Tháng"), t("Paid", "Đã trả"), t("Scheduled", "Theo lịch")]} rows={list.map((r) => [w.monthYear(r.name), money(r.actual), money(r.planned)])} />
    </GlassCard>
  );
}

export interface DueItem { name: string; type: string; day: number; amount: number; paid: boolean }
export function DueCard({ due, month, today, loans, words: w, className }: { due: DueItem[]; month: string; today: string; loans: LoanFigures[]; words: Words; className: string }) {
  const { t, money, full } = w;
  const open = due.filter((d) => !d.paid), sum = open.reduce((a, d) => a + d.amount, 0);
  const late = (d: DueItem) => !d.paid && `${month}-${String(d.day).padStart(2, "0")}` < today;
  const M = w.month(month);
  return (
    <GlassCard className={className}>
      <h2 className="fs-h">{!due.length ? t(`Nothing is due in ${M}`, `${capital(M)} không có kỳ nào đến hạn`) : !open.length ? t(`${capital(M)} is fully paid`, `${capital(M)} đã trả đủ`) : t(`${money(sum)} still to pay in ${M}`, `${capital(M)} còn phải trả ${money(sum)}`)}</h2>
      {due.length > 0 && (
        <ul className="fs-rows">
          {due.map((d, i) => {
            const look = loanLook(loans.find((l) => l.name === d.name)?.colourIndex);
            return (
              <li key={i}>
                <div className="fs-row tx" style={lookStyle(look)}>
                  <Tile look={look} />
                  <span className="a"><b>{d.name}</b><span>{t(`Day ${d.day}`, `Ngày ${d.day}`)}, {d.type}</span></span>
                  <span className="z"><b>{full(d.amount)}</b><span className={d.paid ? "g" : late(d) ? "b" : ""}>{d.paid ? t("Paid", "Đã trả") : late(d) ? t("Past due", "Quá hạn") : t("Not paid yet", "Chưa trả")}</span></span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}

export interface LoanBasics { id: string; name: string; type: string; status: string; locked: boolean; savedRemaining: number; startDate: string; principal: number; remaining: number; monthlyPayment: number; interestRate: number; dueDate: string; remainingMonths: number; paidPercentage: number; nextPeriod: { dueDate: string; payment: number } | null }
/** Một khoản vay: dư nợ, phần gốc đã trả, kỳ tới và các nút. `more` vắng khi phần phân tích chưa tải được. */
export function LoanCard({ loan: d, more, words: w, className, onEdit, onDelete, error, children }: { loan: LoanBasics; more?: LoanFigures; words: Words; className: string; onEdit: () => void; onDelete: () => void; error?: string | null; children: ReactNode }) {
  const { t, vi, money, full, monthYear } = w;
  const look = loanLook(more?.colourIndex);
  const rate = vi ? String(d.interestRate).replace(".", ",") : d.interestRate;
  const settled = d.status !== "active";
  const next = more?.nextDue;
  const nextDate = next?.dueDate ?? d.nextPeriod?.dueDate ?? (d.dueDate !== "N/A" ? d.dueDate : null);
  return (
    <GlassCard className={`${className} fs-item`}>
      <div className="fs-top" style={lookStyle(look)}>
        <Tile look={look} />
        <div><h3 title={d.name}>{d.name}</h3><p>{t(`${d.type}, ${rate}% a year, from ${dmy(d.startDate)}`, `${d.type}, ${rate}%/năm, từ ${dmy(d.startDate)}`)}</p></div>
        <span className="act">
          <button type="button" onClick={onEdit} aria-label={t(`Edit ${d.name}`, `Sửa ${d.name}`)}><Pencil size={17} /></button>
          <button type="button" onClick={onDelete} aria-label={t(`Delete ${d.name}`, `Xoá ${d.name}`)}><Trash2 size={17} /></button>
        </span>
      </div>
      <div className="fs-fig">{full(d.remaining).replace(/\s*₫$/, "")}<small> ₫</small></div>
      <p className="fs-sub">{t(`left of ${full(d.principal)} borrowed`, `dư nợ, trên ${full(d.principal)} gốc`)}</p>
      <Barcode part={d.paidPercentage / 100} tone={paint(look)} label={t(`${d.paidPercentage}% of principal repaid`, `Đã trả ${d.paidPercentage}% gốc`)} />
      <div className="fs-codel">
        <span>{t("Repaid", "Đã trả")} <b>{d.paidPercentage}%</b> {t("of principal", "gốc")}</span>
        {more && more.totalPeriods > 0 && <span>{t(`${more.paidPeriods} of ${more.totalPeriods} payments`, `${more.paidPeriods}/${more.totalPeriods} kỳ`)}</span>}
      </div>
      <Trio items={[
        settled ? null : [t("Monthly", "Mỗi tháng"), money(d.monthlyPayment)],
        more && !settled ? [t("Interest left", "Lãi còn lại"), money(more.interestLeft)] : null,
        more?.payoffDate ? [settled ? t("Settled", "Tất toán") : t("Debt-free", "Hết nợ vào"), monthYear(more.payoffDate)] : null,
        settled ? null : [t("Remaining", "Còn"), t(`~${en(d.remainingMonths, "month")}`, `~${d.remainingMonths} tháng`)],
      ]} />
      <p className="fs-sub fs-gap">
        {settled ? t("Settled, no longer counted as debt", "Đã tất toán, không còn tính vào tổng nợ") : nextDate ? <>{t("Next payment", "Kỳ tới")} {dmy(nextDate)}{next && <>: <b style={{ color: "var(--ink)", fontWeight: 600 }}>{full(next.payment)}</b>, {t(`${money(next.principal)} principal and ${money(next.interest)} interest`, `gồm ${money(next.principal)} gốc và ${money(next.interest)} lãi`)}</>}</> : t("No due date set", "Chưa đặt ngày đến hạn")}
      </p>
      {error && <p role="alert" className="fs-sub" style={{ color: "var(--color-error)" }}>{error}</p>}
      <div className="fs-acts">{children}</div>
    </GlassCard>
  );
}
