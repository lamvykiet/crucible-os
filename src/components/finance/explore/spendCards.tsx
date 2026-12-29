"use client";

import { useMemo } from "react";
import { GlassCard } from "@/components/charts/GlassCard";
import { shiftMonth } from "@/lib/budgets";
import { countOf, cumulative, cutOf, dayOf, daysIn, dimKey, firstMonth, fixedCosts, monthOf, sumOf, weekdayAverages, type LedgerRow } from "@/lib/explore";
import { spendCount, tooThin } from "@/lib/tracks";
import { lookStyle, Tile, type LookOf } from "./look";
import Pills from "./Pills";
import { tipOf, useTip } from "./tip";
import { capital, useWidth, type Words } from "./words";

interface Props { rows: LedgerRow[]; month: string; today: string; words: Words }

/** Ít khoản hơn mức này thì dự báo cuối tháng chỉ là đoán. */
const ENOUGH = 5;

/** Chi cộng dồn từng ngày, đặt cạnh tháng trước. */
export function PaceCard({ rows, month, today, words: w }: Props) {
  const { t, money, full } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const cut = cutOf(month, today);
  const before = shiftMonth(month, -1);
  const now = useMemo(() => cumulative(rows, "out", month, cut), [rows, month, cut]);
  const was = useMemo(() => cumulative(rows, "out", before), [rows, before]);
  const start = firstMonth(rows, "out");
  const known = start !== null && before >= start;
  const at = now.length - 1;
  const v = now[at], d = v - was[Math.min(at, was.length - 1)];
  const B = w.month(before);
  const thin = tooThin(spendCount(rows, month), spendCount(rows, before, cut));
  const title = !known || thin ? t(`${money(v)} spent by day ${at}`, `Đã chi ${money(v)} tới ngày ${at}`)
    : Math.abs(d) < 10_000 ? t(`Level with ${B}`, `Ngang với ${B}`)
    : cut !== null
      ? d > 0 ? t(`Spending ${money(d)} ahead of ${B}`, `Đang chi nhanh hơn ${B} ${money(d)}`) : t(`Spending ${money(-d)} behind ${B}`, `Đang chi ít hơn ${B} ${money(-d)}`)
      : d > 0 ? t(`${money(d)} more than ${B}`, `Chi nhiều hơn ${B} ${money(d)}`) : t(`${money(-d)} less than ${B}`, `Chi ít hơn ${B} ${money(-d)}`);
  const entries = countOf(rows.filter((r) => r.kind === "expense" && monthOf(r.date) === month));
  const forecast = cut === null || v <= 0 ? null
    : entries < ENOUGH ? t(`Only ${entries} entries so far, too few to forecast the month.`, `Mới ghi ${entries} khoản, chưa đủ để dự báo cả tháng.`)
    : t(`On pace for ${money((v / cut) * daysIn(month))} by month end.`, `Đà này cuối tháng khoảng ${money((v / cut) * daysIn(month))}.`);

  const H = 230;
  const max = Math.max(1, ...now, ...(known ? was : [])) * 1.12;
  const X = (day: number) => 3 + (day / 31) * (W - 6);
  const Y = (n: number) => H - 26 - (Math.max(0, n) / max) * (H - 60);
  const line = (a: number[]) => a.map((n, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(n).toFixed(1)}`).join("");
  const ex = X(at), ey = Y(v), bx = Math.min(Math.max(ex - 35, 0), Math.max(0, W - 70));
  const last = Math.max(at, known ? was.length - 1 : 0);
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      {forecast && <p className="fs-sub">{forecast}</p>}
      <p className="fs-keys"><span><i style={{ background: "var(--acc)" }} />{capital(w.month(month))}</span>{known && <span><i style={{ background: "var(--label3)" }} />{capital(B)}</span>}</p>
      <div className="fs-pace" ref={ref}>
        {W > 0 && (
          <svg height={H} role="img" aria-label={`${t("Running total", "Chi cộng dồn")}. ${title}`}>
            <defs><linearGradient id="fs-pace" x2="0" y2="1"><stop stopColor="var(--acc)" stopOpacity={0.42} /><stop offset="1" stopColor="var(--acc)" stopOpacity={0} /></linearGradient></defs>
            <path d={`${line(now)}L${ex} ${Y(0)}L${X(0)} ${Y(0)}Z`} fill="url(#fs-pace)" />
            {known && <path d={line(was)} fill="none" stroke="var(--label3)" strokeWidth={2} strokeDasharray="1 6" strokeLinecap="round" />}
            <path d={line(now)} fill="none" stroke="var(--acc)" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={ex} cy={ey} r={6.5} fill="var(--acc)" stroke="var(--vp-bg)" strokeWidth={3} />
            <g transform={`translate(${bx} ${Math.max(ey - 44, 0)})`}>
              <rect width={70} height={28} rx={14} fill="var(--acc)" />
              <text x={35} y={19} textAnchor="middle" style={{ fill: "var(--acc-ink)", fontWeight: 600 }}>{money(v)}</text>
            </g>
            {[1, 8, 15, 22, 29].map((day) => <text key={day} x={X(day)} y={H - 4} textAnchor="middle">{day}</text>)}
            {Array.from({ length: last }, (_, i) => i + 1).map((day) => (
              <rect key={day} x={X(day - 0.5)} y={0} width={W / 31} height={H} fill="transparent"
                {...tip(tipOf(t(`Up to day ${day}`, `Đến ngày ${day}`), day <= at && `${w.monthShort(month)}: ${full(now[day])}`, known && day < was.length && `${w.monthShort(before)}: ${full(was[day])}`))} />
            ))}
          </svg>
        )}
      </div>
      {layer}
    </GlassCard>
  );
}

const placeKey = (r: LedgerRow) => `${r.who}|${r.sub}`;
const DAY_KEYS = ["0", "1", "2", "3", "4", "5", "6"];
const SHORT_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const SHORT_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Một ngày trung bình tốn bao nhiêu, theo thứ. Bỏ khoản cố định: tiền nhà rơi vào thứ mấy không nói gì về thói quen. */
export function WeekdayCard({ rows, month, today, words: w }: Props) {
  const { t, money, full } = w;
  const avg = useMemo(() => {
    const fixed = new Set([month, shiftMonth(month, -1)].flatMap((m) => fixedCosts(rows, m)).map(placeKey));
    return weekdayAverages(rows, month, today, 3, (r) => fixed.has(placeKey(r)));
  }, [rows, month, today]);
  const top = avg.indexOf(Math.max(...avg));
  const name = (i: number) => w.keyName("out", "dow", DAY_KEYS[i]);
  const any = avg[top] > 0;
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{any ? t(`${name(top)} costs most, ${money(avg[top])} on average`, `${name(top)} tốn nhất, trung bình ${money(avg[top])}`) : t("No spending to compare by weekday yet", "Chưa có khoản chi để so theo thứ")}</h2>
      <p className="fs-sub">{t("An average day over the last 3 months, fixed costs left out", "Trung bình một ngày trong 3 tháng gần nhất, không tính khoản cố định")}</p>
      {any && <Pills
        height={180} label={avg.map((v, i) => `${name(i)} ${money(v)}`).join(", ")}
        data={avg.map((v, i) => ({ key: DAY_KEYS[i], value: v, label: money(v), x: (w.vi ? SHORT_VI : SHORT_EN)[i], on: i === top, tip: tipOf(name(i), t(`${full(v)} a day`, `${full(v)} mỗi ngày`)), aria: `${name(i)}: ${full(v)}` }))}
      />}
    </GlassCard>
  );
}

/** Trăm chấm: phần chi lặp lại hằng tháng và phần còn xoay xở được. */
export function FixedCard({ rows, month, words: w, look }: Omit<Props, "today"> & { look: LookOf }) {
  const { t, money, full, keyName, label } = w;
  const fixed = useMemo(() => fixedCosts(rows, month), [rows, month]);
  const total = useMemo(() => sumOf(rows.filter((r) => (r.kind === "expense" || r.kind === "refund") && monthOf(r.date) === month)), [rows, month]);
  const sum = sumOf(fixed);
  const pc = total > 0 ? Math.min(100, Math.round((sum / total) * 100)) : 0;
  const start = firstMonth(rows, "out");
  const short = start === null || shiftMonth(month, -3) < start;
  return (
    <GlassCard className="fs-w5">
      <h2 className="fs-h">{pc > 0 ? t(`${pc}% is fixed and hard to cut`, `${pc}% là khoản cố định, khó cắt`) : t("No fixed cost found this month", "Tháng này chưa thấy khoản cố định nào")}</h2>
      <p className="fs-sub">{short ? t("Needs 4 months of records to recognise a fixed cost.", "Cần 4 tháng ghi sổ mới nhận ra được khoản cố định.") : t("Fixed: one payment every month for 4 months, for a similar amount. Each dot is 1%.", "Cố định: mỗi tháng một lần, đủ 4 tháng liền, số tiền gần nhau. Mỗi chấm là 1%.")}</p>
      {total > 0 && (
        <>
          <div className="fs-dots" role="img" aria-label={t(`${pc}% fixed, ${100 - pc}% flexible`, `${pc}% cố định, ${100 - pc}% linh hoạt`)}>{Array.from({ length: 100 }, (_, i) => <i key={i} className={i < pc ? "f" : ""} />)}</div>
          <p className="fs-keys">
            <span><i style={{ background: "var(--acc)" }} />{t("Fixed", "Cố định")} <b>{money(sum)}</b></span>
            <span><i style={{ background: "var(--rg-1)" }} />{t("Flexible", "Linh hoạt")} <b>{money(total - sum)}</b></span>
          </p>
        </>
      )}
      {fixed.length > 0 && (
        <ul className="fs-rows fs-end">
          {fixed.slice(0, 3).map((r) => {
            const l = look("group", dimKey("group", r));
            return (
              <li key={`${r.id}|${r.project}`}>
                <div className="fs-row tx" style={lookStyle(l)}>
                  <Tile look={l} />
                  <span className="a"><b>{keyName("out", "who", r.who)}</b><span>{label(r.sub || r.group)}, {t(`day ${dayOf(r.date)}`, `ngày ${dayOf(r.date)}`)}</span></span>
                  <span className="z"><b>{full(r.amount)}</b></span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}
