"use client";

import type { CSSProperties, ReactNode } from "react";
import { GlassCard } from "@/components/charts/GlassCard";
import { addDays, dmy, weekdayDate } from "@/lib/dayNav";
import { formatVND } from "@/lib/formatMoney";
import { groupIcon } from "@/lib/groupViz";
import { groupByDay, ledgerTotals } from "@/lib/ledgerTotals";
import { en } from "@/lib/plural";
import { amountSign, signedSpend } from "../TxLine";
import { lookStyle, OTHER_LOOK, paint, Tile, type Look, type LookOf } from "./look";
import { Trio } from "./parts";
import Pills from "./Pills";
import { tipOf, useTip } from "./tip";
import type { Words } from "./words";

/**
 * Tab Lịch sử: khối tổng của ĐÚNG những dòng đang hiện, lịch bong bóng của tháng (chạm
 * một ngày để lọc), và sổ theo ngày. Cả ba đọc cùng một danh sách đã lọc.
 */
export interface HistoryTx {
  id: string; date: string; type: string; supplier: string; amount: number;
  category: string; subGroup: string; paymentMethod: string; source: string; note: string; accountId: string | null;
}

const kindOf = (tx: { type: string }) => tx.type.trim().toLowerCase();
export const txLook = (tx: HistoryTx, look: LookOf): Look =>
  kindOf(tx) === "expense" || kindOf(tx) === "refund" ? look("group", tx.category)
    : kindOf(tx) === "income" ? { slot: 6, shade: 100, icon: groupIcon(tx.category), letter: "" }
    : { ...OTHER_LOOK, icon: groupIcon(tx.category) };

/** Chi theo nhóm (đã trừ hoàn tiền), nhiều nhất trước. */
function byGroup(rows: HistoryTx[]) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const s = kindOf(r) === "expense" ? r.amount : kindOf(r) === "refund" ? -r.amount : 0;
    if (s) m.set(r.category, (m.get(r.category) ?? 0) + s);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** Các ngày đã qua của tháng và những ngày chưa ghi khoản nào. Hôm nay chưa hết nên chỉ tính khi đã có khoản. */
export function monthDays(month: string, today: string, all: HistoryTx[]) {
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const has = new Set(all.map((r) => r.date));
  return { days, has, past: days.filter((d) => d < today || (d === today && has.has(d))), missing: days.filter((d) => d < today && !has.has(d)) };
}

export function HistoryHero({ rows, scope, calendar, words: w }: {
  rows: HistoryTx[]; scope: string;
  /** Chỉ có khi đang xem trọn một tháng. */
  calendar: ReturnType<typeof monthDays> | null;
  words: Words;
}) {
  const { t, money, label } = w;
  const s = ledgerTotals(rows);
  const incomeOnly = s.spent === 0 && s.income > 0;
  const groups = byGroup(rows), top = groups[0];
  const title = !rows.length ? t("Nothing to add up here", "Không có khoản nào để cộng")
    : incomeOnly ? t(`${en(s.count, "entry", "entries")} coming in`, `${s.count} khoản tiền vào`)
    : !top || top[1] <= 0 ? t(en(s.count, "entry", "entries"), `${s.count} khoản`)
    : groups.length === 1 ? t(`${en(s.count, "entry", "entries")}, all ${label(top[0])}`, `${s.count} khoản, đều là ${label(top[0])}`)
    : t(`${label(top[0])} cost the most, ${money(top[1])}`, `${label(top[0])} tốn nhiều nhất, ${money(top[1])}`);
  const daily = new Map(groupByDay(rows).map((d) => [d.date, incomeOnly ? d.totals.income : d.totals.spent]));
  const peak = Math.max(1, ...daily.values());
  const total = incomeOnly ? `+${formatVND(s.income)}` : signedSpend(s.spent);
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <div aria-live="polite">
        <p className="fs-big" style={total.length > 13 ? { fontSize: 32 } : undefined}>{total}</p>
        <p className="fs-sub fs-vs">{incomeOnly ? t("Received", "Đã thu") : t("Spent, refunds deducted", "Đã chi, trừ hoàn tiền")}. {scope}</p>
      </div>
      {calendar && calendar.past.length > 0 && (
        <>
          <div className="fs-spark" role="img" aria-label={t(`${calendar.past.length - calendar.missing.length} of ${calendar.past.length} days recorded`, `Đã ghi ${calendar.past.length - calendar.missing.length} trên ${calendar.past.length} ngày`)}>
            {calendar.days.map((d) => <i key={d} className={calendar.missing.includes(d) ? "o" : ""} style={{ "--h": `${(Math.max(0, daily.get(d) ?? 0) / peak) * 100}%` } as CSSProperties} />)}
          </div>
          <div className="fs-codel">
            <span>{t("Recorded", "Đã ghi")} <b>{calendar.past.length - calendar.missing.length}/{calendar.past.length}</b> {t("days", "ngày")}</span>
            <span>{calendar.missing.length ? t(`${en(calendar.missing.length, "day")} empty`, `${calendar.missing.length} ngày trống`) : t("none missed", "không sót ngày nào")}</span>
          </div>
        </>
      )}
      <Trio items={[
        [t("Entries", "Số khoản"), s.count],
        !incomeOnly && s.income > 0 ? [t("Income", "Thu"), money(s.income)] : null,
        s.principal > 0 ? [t("Loan principal", "Trả gốc nợ"), money(s.principal)] : null,
        s.transfer > 0 ? [t("Transfers", "Chuyển khoản"), money(s.transfer)] : null,
      ]} />
    </GlassCard>
  );
}

/**
 * Lịch tháng: bong bóng to theo tiền chi, màu của nhóm tốn nhất hôm đó. Tiền theo bộ lọc
 * đang bật; ngày trống thì tính trên MỌI giao dịch, vì lọc không làm một ngày thành sót.
 * Bắt đầu từ Chủ nhật, giống lịch giấy và bảng người dùng đang dùng.
 */
export function MonthCalendar({ calendar: c, rows, today, selected, filtered, onPick, words: w, look }: {
  calendar: ReturnType<typeof monthDays>; rows: HistoryTx[]; today: string; selected: string | null; filtered: boolean; onPick: (day: string | null) => void; words: Words; look: LookOf;
}) {
  const { t, vi, money, full, label } = w;
  const { on: tip, layer } = useTip();
  const by = new Map(groupByDay(rows).map((d) => [d.date, d]));
  const max = Math.max(1, ...[...by.values()].map((d) => d.totals.spent));
  const peak = [...by.values()].reduce<{ date: string; v: number } | null>((a, d) => (d.totals.spent > (a?.v ?? 0) ? { date: d.date, v: d.totals.spent } : a), null);
  const lead = new Date(`${c.days[0]}T00:00:00Z`).getUTCDay();
  const heads = vi ? ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <GlassCard className="fs-w7">
      <div className="fs-hd">
        <h2 className="fs-h">{peak ? t(`${weekdayDate(peak.date, false)} cost the most, ${money(peak.v)}`, `${weekdayDate(peak.date, true)} chi nhiều nhất, ${money(peak.v)}`) : t("No spending this month", "Tháng này chưa có khoản chi")}</h2>
        {selected && <button type="button" onClick={() => onPick(null)} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Show whole month", "Xem cả tháng")}</button>}
      </div>
      <p className="fs-sub">{filtered ? t("Amounts follow your filters. ", "Số tiền theo bộ lọc đang bật. ") : ""}{t("Tap a day to see only that day. A dashed ring is a day with nothing recorded.", "Chạm một ngày để chỉ xem ngày đó. Vòng nét đứt là ngày chưa ghi khoản nào.")}</p>
      <div className="fs-cal">
        {heads.map((h) => <span key={h} className="w" aria-hidden>{h}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {c.days.map((d) => {
          const day = by.get(d), spent = day?.totals.spent ?? 0, income = day?.totals.income ?? 0;
          const gap = c.missing.includes(d);
          const top = day ? byGroup(day.rows)[0] : undefined;
          const size = spent > 0 ? 10 + 24 * Math.sqrt(spent / max) : 0;
          return (
            <button key={d} type="button" disabled={d > today && !day} aria-pressed={selected === d} onClick={() => onPick(selected === d ? null : d)}
              className={d === today ? "now" : ""}
              aria-label={`${weekdayDate(d, vi)}: ${gap ? t("nothing recorded", "chưa ghi") : [full(spent), income > 0 && `${t("income", "thu")} ${full(income)}`].filter(Boolean).join(", ")}`}
              {...tip(gap ? tipOf(weekdayDate(d, vi), t("Nothing recorded", "Chưa ghi khoản nào")) : day ? tipOf(weekdayDate(d, vi), spent !== 0 && `${t("Spent", "Chi")}: ${signedSpend(spent)}`, income > 0 && `${t("Income", "Thu")}: +${full(income)}`, ...day.rows.slice(0, 3).map((r) => `${r.supplier}: ${amountSign(r.type)}${full(r.amount)}`), day.rows.length > 3 && t(`and ${day.rows.length - 3} more`, `và ${day.rows.length - 3} khoản nữa`)) : null)}>
              <span className="n">{Number(d.slice(8))}</span>
              <span className="o">{size > 0 ? <i style={{ width: size, height: size, background: top ? paint(look("group", top[0])) : "var(--trk)" }} /> : gap ? <i className="gap" /> : null}</span>
              <span className="m">{spent !== 0 ? `${spent < 0 ? "+" : ""}${money(Math.abs(spent))}` : ""}{income > 0 && <em>+{money(income)}</em>}</span>
            </button>
          );
        })}
      </div>
      <p className="fs-keys">{byGroup(rows).filter(([, v]) => v > 0).slice(0, 5).map(([g]) => <span key={g}><i style={{ background: paint(look("group", g)) }} />{label(g)}</span>)}</p>
      {layer}
    </GlassCard>
  );
}

/** Khoảng ngày tự chọn: cột theo ngày nếu trong 31 ngày, dài hơn thì theo tháng. */
export function RangePills({ rows, words: w, onBack, scope }: { rows: HistoryTx[]; words: Words; onBack: () => void; scope: string }) {
  const { t, money, full, monthYear } = w;
  const days = groupByDay(rows);
  const first = days[days.length - 1]?.date, last = days[0]?.date;
  const daily = !!first && addDays(first, 31) > last;
  const sum = new Map<string, number>();
  if (first && daily) for (let d = first; d <= last; d = addDays(d, 1)) sum.set(d, 0);
  else if (first) for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); ; m === 12 ? (y++, m = 1) : m++) {
    const k = `${y}-${String(m).padStart(2, "0")}`;
    if (k > last.slice(0, 7)) break;
    sum.set(k, 0);
  }
  for (const d of days) { const k = daily ? d.date : d.date.slice(0, 7); sum.set(k, (sum.get(k) ?? 0) + d.totals.spent); }
  const list = [...sum];
  const top = list.reduce<[string, number] | null>((a, x) => (x[1] > (a?.[1] ?? 0) ? x : a), null);
  const name = (k: string) => (daily ? dmy(k) : monthYear(k));
  const every = Math.ceil(list.length / 8);
  return (
    <GlassCard className="fs-w7">
      <div className="fs-hd">
        <h2 className="fs-h">{top ? t(`${name(top[0])} cost the most, ${money(top[1])}`, `${daily ? "Ngày" : "Tháng"} ${name(top[0])} chi nhiều nhất, ${money(top[1])}`) : t("No spending in this range", "Khoảng này chưa có khoản chi")}</h2>
        <button type="button" onClick={onBack} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Back to monthly view", "Quay lại xem theo tháng")}</button>
      </div>
      <p className="fs-sub">{scope}</p>
      {top && (
        <Pills label={t("Spending over the range", "Chi theo thời gian")} data={list.map(([k, v], i) => ({
          key: k, value: v, label: v > 0 ? money(v) : "", on: k === top[0],
          x: (list.length - 1 - i) % every === 0 ? (daily ? k.slice(8) : list.length > 14 ? `${k.slice(5, 7)}/${k.slice(2, 4)}` : w.monthShort(k)) : "",
          tip: tipOf(name(k), signedSpend(v)), aria: `${name(k)}: ${full(v)}`,
        }))} />
      )}
    </GlassCard>
  );
}

/** Sổ theo ngày: số ngày lớn bên trái, các khoản bên phải. */
export function DayBook<T extends HistoryTx>({ days, words: w, look, meta, dated, onOpen, children }: {
  days: { date: string; rows: T[]; totals: ReturnType<typeof ledgerTotals> }[]; words: Words; look: LookOf; meta: (tx: T) => string;
  /** Khoảng ngày tự chọn trải nhiều tháng: ghi rõ tháng năm cạnh số ngày. */
  dated: boolean; onOpen: (tx: T) => void; children?: ReactNode;
}) {
  const { t, vi, label } = w;
  return (
    <GlassCard className="fs-w12">
      <h2 className="sr-only">{t("Entries by day", "Các khoản theo ngày")}</h2>
      {days.map((d) => (
        <section key={d.date} className="fs-diary">
          <h3>
            <b>{Number(d.date.slice(8))}</b>
            <span>{weekdayDate(d.date, vi).split(",")[0]}<small>{dated ? `${t("Month", "Tháng")} ${d.date.slice(5, 7)}/${d.date.slice(0, 4)}` : t(en(d.rows.length, "entry", "entries"), `${d.rows.length} khoản`)}</small></span>
            <em>{d.totals.spent !== 0 ? signedSpend(d.totals.spent) : d.totals.income > 0 ? `+${formatVND(d.totals.income)}` : ""}</em>
          </h3>
          <ul className="fs-rows">
            {d.rows.map((tx) => {
              const l = txLook(tx, look), sign = amountSign(tx.type);
              return (
                <li key={tx.id}>
                  <button type="button" className="fs-row tx" style={lookStyle(l)} onClick={() => onOpen(tx)}>
                    <Tile look={l} />
                    <span className="a"><b title={tx.supplier}>{tx.supplier || label(tx.category)}</b><span>{meta(tx)}</span>{tx.note && <span>{tx.note}</span>}</span>
                    <span className="z"><b style={sign === "+" ? { color: "var(--good-t)" } : undefined}>{sign}{formatVND(tx.amount)}</b></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {children}
    </GlassCard>
  );
}
