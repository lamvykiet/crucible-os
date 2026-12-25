"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  inBucket, measureOf, runningTotals, timeBuckets, unevenness, weekdayOf, PROJECT_PREFIX,
  type Item, type LedgerRow, type Slice,
} from "@/lib/explore";
import type { BudgetLine } from "@/lib/useExplore";
import { capital, type Words } from "./words";

// Năm cách xem của bảng Phân tích. Mỗi hàm trả về CÂU KẾT LUẬN tính từ dữ liệu
// (docs/bieu-do.md §1), dòng giải thích cách đọc, và hình.

export interface ViewResult { headline: string; how: string; body: ReactNode }
interface Ctx { s: Slice; w: Words; onPick: (key: string) => void }

const flowOf = (s: Slice) => (s.side === "in" ? "in" : "out");
const verb = (s: Slice, w: Words) => (s.side === "in" ? w.t("income", "thu") : w.t("spending", "chi"));
const nothing = (s: Slice, w: Words) => (s.side === "in" ? w.t("No income here yet", "Chưa có khoản thu nào") : w.t("No spending here yet", "Chưa có khoản chi nào"));
const share = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 100) : 0);
const tone = (s: Slice, key: string) => {
  const d = s.query.dim;
  if (d === "source") return key === "business" ? "hatch" : key === "other" ? "soft" : "";
  return key.startsWith(PROJECT_PREFIX) || (d === "scope" && key === "project") ? "hatch" : "";
};

/** "▲ 1,2tr" so với kỳ đối chiếu; chi tăng là xấu, thu tăng là tốt. */
function Shift({ s, r, w }: { s: Slice; r: Item; w: Words }) {
  const { t, money, times } = w;
  if (!s.comparable) return null;
  const count = s.measure === "count";
  const d = r.now - r.was;
  if (!r.was && r.now) return <>{t("not there before", "kỳ trước không có")}</>;
  if (Math.abs(d) < (count ? 0.5 : 1000)) return <>{t("no change", "không đổi")}</>;
  const bad = !count && (d > 0) !== (s.side === "in");
  return <span className={bad ? "fx-bad" : ""}>{d > 0 ? "▲" : "▼"} {count ? times(Math.abs(d)) : money(Math.abs(d))}</span>;
}

const RANK_MAX = 10;
export function rankView({ s, w, onPick }: Ctx, budgets: BudgetLine[] | null | undefined, principalOf: (group: string) => number): ViewResult {
  const { t, money, full, times, measured, keyName, versus } = w;
  const { dim, filters } = s.query;
  const ordered = dim === "dow" || dim === "size";
  const shown = ordered ? s.items : s.items.slice(0, RANK_MAX);
  const rest = ordered ? [] : s.items.slice(RANK_MAX);
  const scale = Math.max(1, ...shown.map((r) => Math.max(r.now, r.was)));
  const top = [...s.items].sort((a, b) => b.now - a.now)[0];
  const name = (r: Item) => keyName(s.side, dim, r.key);
  const withBudget = s.side === "out" && dim === "group" && s.months.length === 1 && s.measure === "sum" && filters.length === 0;

  let headline = nothing(s, w);
  if (top && top.now > 0) {
    const n = name(top);
    const pc = share(top.now, s.total);
    const of = filters.length
      ? t("of what is in view", "phần đang soi")
      : s.side === "in" ? t("of all income", "tổng thu") : t("of all spending", "tổng chi");
    headline =
      s.measure === "count"
        ? t(`${n} comes up most often: ${top.now} of ${s.count} entries`, `${n}: nhiều lần nhất, ${top.now} trên ${s.count} lần`)
        : s.measure === "avg"
          ? t(`${n} is the priciest each time, ${money(top.now)} on average`, `${n}: mỗi lần nhiều tiền nhất, trung bình ${money(top.now)}`)
          : dim === "size"
            ? t(`Entries of ${n.toLowerCase()} take the most: ${money(top.now)}, ${pc}% ${of}`, `Khoản ${n.replace(/^[DT]/, (c) => c.toLowerCase())} chiếm nhiều tiền nhất: ${money(top.now)}, ${pc}% ${of}`)
            : s.side === "in"
              ? t(`${n} brought in the most: ${money(top.now)}, ${pc}% ${of}`, `${n} mang về nhiều nhất: ${money(top.now)}, ${pc}% ${of}`)
              : t(`${n} cost the most: ${money(top.now)}, ${pc}% ${of}`, `${n} tốn nhất: ${money(top.now)}, ${pc}% ${of}`);
  }

  const noteOf = (r: Item): ReactNode => {
    const b = withBudget ? budgets?.find((x) => x.group === r.key) : undefined;
    if (b) {
      const pc = Math.round((b.actual / b.budget) * 100);
      const extra = b.actual - r.sum;
      return (
        <>
          <span className={pc > 100 ? "fx-bad" : ""}>{t(`${pc}% of the ${money(b.budget)} budget`, `${pc}% ngân sách ${money(b.budget)}`)}</span>
          {extra >= 1000 && ` (${principalOf(r.key) > 0 ? t(`incl. ${money(extra)} principal`, `cộng ${money(extra)} trả gốc`) : t(`incl. ${money(extra)} for projects`, `cộng ${money(extra)} của dự án`)})`}
        </>
      );
    }
    return s.measure === "sum" ? `${share(r.now, s.total)}% · ${times(r.count)}` : s.measure === "count" ? money(r.sum) : times(r.count);
  };

  const restRows = rest.flatMap((r) => r.rows);
  return {
    headline,
    how: `${s.comparable ? t(`The tick marks ${versus(s)}. `, `Vạch đứng là ${versus(s)}. `) : ""}${t("Tap a row to look inside it.", "Bấm một dòng để soi riêng.")}`,
    body: (
      <>
        <ul className="fx-rows">
          {shown.map((r) => (
            <li key={r.key}>
              <button type="button" className="fx-row" onClick={() => onPick(r.key)}>
                <span className="nm">{name(r)}</span>
                <span className="rb" aria-hidden>
                  {r.now > 0 && <i className={`fx-${flowOf(s)} ${tone(s, r.key)}`} style={{ width: `${(r.now / scale) * 100}%` }} />}
                  {s.comparable && r.was > 0 && <u style={{ left: `${(r.was / scale) * 100}%` }} />}
                </span>
                <span className="am">{s.measure === "count" ? times(r.now) : full(r.now)}</span>
                <span className="ft a">{noteOf(r)}</span>
                <span className="ft z"><Shift s={s} r={r} w={w} /></span>
              </button>
            </li>
          ))}
        </ul>
        {rest.length > 0 && (
          <p className="fx-sub">
            {t(`${rest.length} smaller ones, ${measured(measureOf(restRows, s.measure), s.measure)} together. All of them are in the table.`,
              `Còn ${rest.length} mục nhỏ hơn, cộng lại ${measured(measureOf(restRows, s.measure), s.measure)}. Xem đủ trong bảng số.`)}
          </p>
        )}
      </>
    ),
  };
}

export function whyView({ s, w, onPick }: Ctx): ViewResult {
  const { t, money, keyName, versus } = w;
  if (!s.comparable)
    return {
      headline: t("Needs something to compare with", "Cần một mốc để so"),
      how: t("Pick “Period before” or “Same period last year” under Compare with.", "Chọn “Kỳ liền trước” hoặc “Cùng kỳ năm trước” ở ô So với."),
      body: null,
    };
  const moved = s.items.map((r) => ({ ...r, d: r.sum - r.wasSum })).filter((r) => Math.abs(r.d) >= 1000).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const shown = moved.slice(0, 9);
  const max = Math.max(1, ...shown.map((r) => Math.abs(r.d)));
  const d = s.total - s.totalBefore;
  const lead = moved.find((r) => r.d > 0 === d > 0);
  const what = capital(verb(s, w));
  const name = (r: Item) => keyName(s.side, s.query.dim, r.key);
  const sign = (v: number) => `${v > 0 ? "+" : "−"}${money(Math.abs(v))}`;
  return {
    headline: !moved.length
      ? t(`${what} is unchanged on ${versus(s)}`, `${what} không đổi so với ${versus(s)}`)
      : t(
          `${what} ${d >= 0 ? "rose" : "fell"} ${money(Math.abs(d))}${lead ? `, mostly from ${name(lead)} (${sign(lead.d)})` : ""}`,
          `${what} ${d >= 0 ? "tăng" : "giảm"} ${money(Math.abs(d))}${lead ? `, nhiều nhất là do ${name(lead)} (${sign(lead.d)})` : ""}`
        ),
    how: t(
      `From ${money(s.totalBefore)} (${versus(s)}) to ${money(s.total)}. Right is up, left is down.`,
      `Từ ${money(s.totalBefore)} (${versus(s)}) thành ${money(s.total)}. Bên phải là tăng, bên trái là giảm.`
    ),
    body: (
      <ul className="fx-rows">
        {shown.map((r) => {
          const good = r.d > 0 === (s.side === "in");
          const style: CSSProperties = { width: `${(Math.abs(r.d) / max) * 50}%`, ...(r.d > 0 ? { left: "50%" } : { left: "auto", right: "50%" }) };
          return (
            <li key={r.key}>
              <button type="button" className="fx-row" onClick={() => onPick(r.key)}>
                <span className="nm">{name(r)}</span>
                <span className="rb mid" aria-hidden><i className={good ? "good" : "bad"} style={style} /><u style={{ left: "50%" }} /></span>
                <span className={`am ${good ? "" : "fx-bad"}`}>{sign(r.d)}</span>
                <span className="ft a">{money(r.wasSum)} → {money(r.sum)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    ),
  };
}

const MINI_H = 92;
function Mini({ values, labels, s, w, width }: { values: number[]; labels: string[]; s: Slice; w: Words; width: number }) {
  const top = 18, bottom = 18;
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(...values));
  const slot = width / values.length;
  const bw = Math.min(20, Math.max(2, slot - (values.length > 20 ? 1.5 : 4)));
  const mid = peak > labels.length * 0.2 && peak < labels.length * 0.8;
  return (
    <svg viewBox={`0 0 ${width} ${MINI_H}`} width={width} height={MINI_H} role="img" aria-label={w.t(`Highest ${labels[peak]}: ${w.measured(values[peak], s.measure)}`, `Cao nhất ${labels[peak]}: ${w.measured(values[peak], s.measure)}`)}>
      <line x1="0" x2={width} y1={MINI_H - bottom} y2={MINI_H - bottom} stroke="var(--sep)" />
      {values.map((v, i) => {
        if (v <= 0) return null;
        const h = Math.max(1.5, (v / max) * (MINI_H - top - bottom));
        return <rect key={i} x={slot * i + (slot - bw) / 2} y={MINI_H - bottom - h} width={bw} height={h} rx={Math.min(3, bw / 3)} fill={`var(--flow-${flowOf(s)})`} opacity={i === peak ? 1 : 0.5} />;
      })}
      {values[peak] > 0 && <text className="s" x={Math.min(Math.max(slot * (peak + 0.5), 28), width - 28)} y={top - 6} textAnchor="middle">{w.measured(values[peak], s.measure)}</text>}
      <text x="0" y={MINI_H - 3}>{labels[0]}</text>
      {labels.length > 1 && <text x={width} y={MINI_H - 3} textAnchor="end">{labels[labels.length - 1]}</text>}
      {mid && values[peak] > 0 && <text x={slot * (peak + 0.5)} y={MINI_H - 3} textAnchor="middle">{labels[peak]}</text>}
    </svg>
  );
}

export function timeView({ s, w, onPick }: Ctx, W: number): ViewResult {
  const { t, monthShort, month, measured, keyName } = w;
  const buckets = timeBuckets(s);
  const one = s.months.length === 1;
  const labels = buckets.map((b) => (b.day ? `${b.day}/${Number(b.key.slice(5, 7))}` : monthShort(b.key)));
  const values = (rows: LedgerRow[]) => buckets.map((b) => Math.max(0, measureOf(rows.filter(inBucket(b.key)), s.measure)));
  const panels = [
    { key: null as string | null, name: s.side === "in" ? t("All income", "Tổng thu") : t("All spending", "Tổng chi"), rows: s.rows },
    ...[...s.items].filter((r) => r.sum > 0).sort((a, b) => b.sum - a.sum).slice(0, 5).map((r) => ({ key: r.key as string | null, name: keyName(s.side, s.query.dim, r.key), rows: r.rows })),
  ].map((p) => ({ ...p, v: values(p.rows) }));
  const cols = W >= 720 ? 3 : W >= 330 ? 2 : 1;
  const width = Math.floor((W - (cols - 1) * 20) / cols);
  const all = panels[0].v;
  const peak = all.indexOf(Math.max(...all));
  const rhythm = panels.slice(1).filter((p) => p.v.filter((v) => v > 0).length > 1).map((p) => ({ name: p.name, u: unevenness(p.v) })).sort((a, b) => a.u - b.u);
  return {
    headline: !s.rows.length
      ? nothing(s, w)
      : !one && rhythm.length > 1
        ? t(`${rhythm[0].name} is the steadiest, ${rhythm[rhythm.length - 1].name} swings the most`, `${rhythm[0].name} đều nhất, ${rhythm[rhythm.length - 1].name} lên xuống nhiều nhất`)
        : one
          ? t(`The highest day is ${labels[peak]}: ${measured(all[peak], s.measure)}`, `Cao nhất là ngày ${labels[peak]}: ${measured(all[peak], s.measure)}`)
          : t(`The highest month is ${month(buckets[peak].key)}: ${measured(all[peak], s.measure)}`, `Cao nhất là ${month(buckets[peak].key)}: ${measured(all[peak], s.measure)}`),
    how: one
      ? t("Each panel has its own scale so the rhythm shows. The dark column is the highest day.", "Mỗi ô một mục, có thước riêng để thấy nhịp lên xuống. Cột đậm là ngày cao nhất.")
      : t("Each panel has its own scale so the rhythm shows. The dark column is the highest month.", "Mỗi ô một mục, có thước riêng để thấy nhịp lên xuống. Cột đậm là tháng cao nhất."),
    body: (
      <div className="fx-minis" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {panels.map((p) => (
          <div key={p.key ?? "all"}>
            <div className="mh">
              {p.key !== null ? <button type="button" onClick={() => onPick(p.key!)}>{p.name}</button> : <b>{p.name}</b>}
              <span>{measured(measureOf(p.rows, s.measure), s.measure)}</span>
            </div>
            <Mini values={p.v} labels={labels} s={s} w={w} width={width} />
          </div>
        ))}
      </div>
    ),
  };
}

const CUM_H = 240;
const CUM_STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map((x) => x * 1e6);
export function cumView({ s, w }: Ctx, W: number, ledger: LedgerRow[]): ViewResult {
  const { t, money, monthShort, versus, spanText } = w;
  const { now, was, labels } = runningTotals(ledger, s);
  const one = s.months.length === 1;
  const last = now.reduce<number>((a, v, i) => (v === null ? a : i), 0);
  const max = Math.max(1, ...now.map((v) => v ?? 0), ...was.map((v) => v ?? 0));
  const step = CUM_STEPS.find((x) => max / x <= 4) ?? 1e10;
  const left = W < 480 ? 0 : 48;
  const X = (i: number) => left + (W - left - 6) * (labels.length > 1 ? i / (labels.length - 1) : 0);
  const Y = (v: number) => CUM_H - 24 - (Math.max(0, v) / max) * (CUM_H - 24 - 28);
  const path = (v: (number | null)[]) => v.map((x, i) => (x === null ? "" : `${i ? "L" : "M"}${X(i)},${Y(x)}`)).join("");
  const d = s.total - s.totalBefore;
  const lx = X(last);
  const above = !s.comparable || d >= 0;
  const what = verb(s, w);
  const running = one && s.cutDay !== null;
  const ticks = one ? [0, 9, 19, 30] : labels.map((_, i) => i).filter((i) => labels.length <= 6 || i % 2 === 0 || i === labels.length - 1);
  return {
    headline: s.comparable
      ? t(
          `${running ? `By day ${s.cutDay}, ` : ""}${what} is ${money(s.total)}, ${money(Math.abs(d))} ${d >= 0 ? "more" : "less"} than ${versus(s)}`,
          `${running ? `Tới ngày ${s.cutDay} đã ${what}` : `Kỳ này ${what}`} ${money(s.total)}, ${d >= 0 ? "hơn" : "kém"} ${versus(s)} ${money(Math.abs(d))}`
        )
      : t(`${capital(what)} this period: ${money(s.total)}`, `Kỳ này ${what} ${money(s.total)}`),
    how: s.comparable
      ? t(`Solid line: this period. Dashed: ${spanText(s.againstMonths)}, at ${money(s.totalBefore)} by the same point.`, `Đường liền: kỳ này. Đường đứt: ${spanText(s.againstMonths)}, tới cùng thời điểm là ${money(s.totalBefore)}.`)
      : t("Pick something under Compare with to see whether this is faster or slower.", "Chọn một mốc ở ô So với để thấy nhanh hay chậm hơn."),
    body: (
      <div className="fx-chart">
        <svg viewBox={`0 0 ${W} ${CUM_H}`} width={W} height={CUM_H} role="img" aria-label={t("Running total", "Cộng dồn")}>
          {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={left} x2={W} y1={Y(v)} y2={Y(v)} stroke="var(--sep)" />
              {left > 0 && <text x={left - 8} y={Y(v) + 4} textAnchor="end">{money(v)}</text>}
            </g>
          ))}
          {was.length > 0 && <path d={path(was)} fill="none" stroke="var(--label3)" strokeWidth={2} strokeDasharray="5 4" />}
          <path d={path(now)} fill="none" stroke={`var(--flow-${flowOf(s)})`} strokeWidth={2.5} strokeLinejoin="round" />
          <circle cx={lx} cy={Y(now[last] ?? 0)} r={5} fill={`var(--flow-${flowOf(s)})`} stroke="var(--card)" strokeWidth={2} />
          <text className="s halo" x={lx > W / 2 ? lx - 8 : lx + 8} y={Y(now[last] ?? 0) + (above ? -10 : 20)} textAnchor={lx > W / 2 ? "end" : "start"}>
            {t("This period", "Kỳ này")} {money(now[last] ?? 0)}
          </text>
          {ticks.map((i) => <text key={i} x={X(i)} y={CUM_H - 6} textAnchor={i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}>{one ? labels[i] : monthShort(labels[i])}</text>)}
        </svg>
      </div>
    ),
  };
}

const DOW = ["0", "1", "2", "3", "4", "5", "6"];
export function heatView({ s, w, onPick }: Ctx): ViewResult {
  const { t, vi, money, month, monthShort, measured, keyName } = w;
  const one = s.months.length === 1;
  const cols = one ? DOW : s.months;
  const ordered = s.query.dim === "dow" || s.query.dim === "size";
  const rows = s.items.filter((r) => r.sum > 0).sort((a, b) => (ordered ? 0 : b.sum - a.sum)).slice(0, 10);
  const values = rows.map((r) => cols.map((c) => Math.max(0, measureOf(r.rows.filter((x) => (one ? String(weekdayOf(x.date)) === c : inBucket(c)(x))), s.measure))));
  const max = Math.max(1, ...values.flat());
  let bi = 0, bj = 0;
  values.forEach((r, i) => r.forEach((v, j) => { if (v > values[bi][bj]) { bi = i; bj = j; } }));
  const colHead = (c: string) => (one ? (vi ? (c === "6" ? "CN" : `T${Number(c) + 2}`) : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"][Number(c)]) : monthShort(c));
  // Ô hẹp: tính bằng triệu, một số lẻ, không kèm đơn vị.
  const cell = (v: number) =>
    s.measure === "count" ? (v ? String(v) : "") : !v ? "" : v < 50_000 ? "<0,1".replace(",", vi ? "," : ".") : v >= 1e9 ? money(v) : (v / 1e6).toLocaleString(vi ? "vi-VN" : "en-US", { maximumFractionDigits: v >= 1e8 ? 0 : 1 });
  return {
    headline: rows.length
      ? t(
          `Darkest: ${keyName(s.side, s.query.dim, rows[bi].key)}, ${one ? keyName(s.side, "dow", cols[bj]) : month(cols[bj])}, ${measured(values[bi][bj], s.measure)}`,
          `Đậm nhất: ${keyName(s.side, s.query.dim, rows[bi].key)}, ${one ? keyName(s.side, "dow", cols[bj]).toLowerCase() : month(cols[bj])}, ${measured(values[bi][bj], s.measure)}`
        )
      : nothing(s, w),
    how: `${one ? t("Columns are weekdays", "Cột là thứ trong tuần") : t("Columns are months", "Cột là tháng")}, ${t("darker means more.", "ô càng đậm càng nhiều.")} ${s.measure === "count" ? t("Cells show how many times.", "Số trong ô là số lần.") : t("Cells are in millions.", "Số trong ô tính bằng triệu đồng.")}`,
    body: rows.length === 0 ? null : (
      <div className="fx-scroll" data-end={one ? undefined : ""}>
        <table className="fx-heat">
          <thead><tr><td />{cols.map((c) => <th key={c} scope="col">{colHead(c)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <th scope="row"><button type="button" onClick={() => onPick(r.key)}>{keyName(s.side, s.query.dim, r.key)}</button></th>
                {values[i].map((v, j) => (
                  <td key={cols[j]} className={v ? `heat-${flowOf(s)} ${v / max > 0.6 ? "top" : ""}` : ""} style={v ? ({ "--p": v / max } as CSSProperties) : undefined}>{cell(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  };
}

