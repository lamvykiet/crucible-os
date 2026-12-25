"use client";

import { useId, useState } from "react";
import { useWidth, type Words } from "./words";

export interface BarPart {
  name: string;
  flow: "in" | "out";
  /** hatch = dự án/kinh doanh · soft = phần phụ */
  tone?: "hatch" | "soft";
  values: number[];
}

const H = 210;
const TOP = 26;
const BOTTOM = 26;
const STEPS = [1, 2, 5, 10, 20, 30, 50, 100, 200, 500, 1000, 2000, 5000].map((x) => x * 1e6);

/**
 * Cột 12 tháng, bấm một cột để xem tháng đó. `stacks`: mỗi phần tử là một cột trong
 * tháng (thu | tiền ra), mỗi cột gồm các khúc chồng lên nhau.
 */
export default function MonthBars({ months, selected, onSelect, stacks, note, words, label }: {
  months: string[];
  selected: string;
  onSelect: (m: string) => void;
  stacks: BarPart[][];
  /** Số ghi trên cột đang chọn. */
  note: (i: number) => string;
  words: Words;
  label: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { money, full, monthYear, monthShort } = words;

  const narrow = W < 480;
  const left = narrow ? 0 : 44;
  const totals = stacks.map((s) => months.map((_, i) => s.reduce((a, p) => a + Math.max(0, p.values[i]), 0)));
  const max = Math.max(1, ...totals.flat());
  const step = STEPS.find((s) => max / s <= 3.3) ?? 1e10;
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => H - BOTTOM - (v / top) * (H - BOTTOM - TOP);
  const slot = (W - left) / months.length;
  const n = stacks.length;
  const w = Math.max(3, Math.min(n > 1 ? 14 : 24, (slot - 5) / n - 2));
  const fill = (p: BarPart) => (p.tone === "hatch" ? `url(#${id}-${p.flow})` : `var(--flow-${p.flow})`);

  return (
    <div ref={ref} className="fx-chart" style={{ height: H }}>
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="group" aria-label={label}>
          <defs>
            {(["in", "out"] as const).map((f) => (
              <pattern key={f} id={`${id}-${f}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={`var(--flow-${f})`} opacity=".24" />
                <rect width="3" height="6" fill={`var(--flow-${f})`} />
              </pattern>
            ))}
          </defs>
          {(narrow ? [0] : Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)).map((v) => (
            <g key={v}>
              <line x1={left} x2={W} y1={y(v)} y2={y(v)} stroke="var(--sep)" />
              {!narrow && <text x={left - 8} y={y(v) + 4} textAnchor="end">{money(v)}</text>}
            </g>
          ))}
          {months.map((m, i) => {
            const on = m === selected;
            const cx = left + slot * i + slot / 2;
            const tall = Math.max(...totals.map((a) => a[i]));
            return (
              <g key={m}>
                {stacks.map((s, k) => {
                  const x = cx - (n * w + (n - 1) * 2) / 2 + k * (w + 2);
                  const live = s.filter((p) => p.values[i] > 0);
                  return live.map((p, j) => {
                    const base = live.slice(0, j).reduce((a, q) => a + q.values[i], 0);
                    const last = j === live.length - 1;
                    const gap = last ? 0 : 2;
                    const h = Math.max(1, (p.values[i] / top) * (H - BOTTOM - TOP) - gap);
                    const y1 = y(base + p.values[i]) + gap;
                    const r = last ? Math.min(4, h, w / 2) : 0;
                    return (
                      <path
                        key={p.name}
                        d={`M${x},${y1 + h}V${y1 + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y1 + h}z`}
                        fill={fill(p)}
                        opacity={(p.tone === "soft" ? 0.4 : 1) * (on ? 1 : 0.5)}
                      />
                    );
                  });
                })}
                <text x={cx} y={H - 8} textAnchor="middle" className={on ? "s" : ""}>{narrow ? Number(m.slice(5)) : monthShort(m)}</text>
                {on && <text className="s" x={Math.min(Math.max(cx, left + 34), W - 34)} y={y(tall) - 8} textAnchor="middle">{note(i)}</text>}
                <rect
                  className="hit" x={left + slot * i} y={0} width={slot} height={H} rx={8} tabIndex={0} role="button" aria-pressed={on}
                  aria-label={`${monthYear(m)}: ${stacks.flat().filter((p) => p.values[i]).map((p) => `${p.name} ${money(p.values[i])}`).join(", ") || "0"}`}
                  onClick={() => onSelect(m)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(m); } }}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && W > 0 && (
        <div className="fx-tip" style={{ left: Math.min(Math.max(left + slot * (hover + 0.5), 110), Math.max(110, W - 110)) }} aria-hidden>
          <b>{monthYear(months[hover])}</b>
          {stacks.flat().filter((p) => p.values[hover]).map((p) => <span key={p.name}>{p.name}: {full(p.values[hover])}</span>)}
        </div>
      )}
    </div>
  );
}

/** Ô màu + tên, đứng ngay dưới tiêu đề. */
export function FlowKeys({ items }: { items: { flow: "in" | "out"; tone?: "hatch" | "soft"; name: string; value?: string }[] }) {
  return (
    <div className="fx-keys">
      {items.map((k) => (
        <span key={k.name}><i className={`fx-${k.flow} ${k.tone ?? ""}`} aria-hidden />{k.name}{k.value !== undefined && <b>{k.value}</b>}</span>
      ))}
    </div>
  );
}

/** Bảng số của một biểu đồ, gấp lại sẵn. */
export function NumberTable({ words, head, rows }: { words: Words; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="fx-tb">
      <summary>{words.t("Show the numbers", "Xem bảng số")}</summary>
      <div className="fx-scroll">
        <table>
          <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}
