import type { ReactNode } from "react";
import { bubbles } from "@/lib/bubblePack";
import { dimKey, monthOf, type Dim, type LedgerRow } from "@/lib/explore";
import type { StageItem } from "./Stage";
import { inkOn, paint, type LookOf } from "./look";
import { tipOf, type Tip } from "./tip";
import { capital, shortName, type Words } from "./words";

/**
 * Năm hình của khung Phân tích. Mỗi hàm nhận cùng một danh sách mục và trả về: câu kết
 * luận, hình, và chỗ đứng của từng hạt icon (thiếu chỗ thì hạt ẩn, mục vẫn có ở danh
 * sách bên cạnh). Diện tích luôn tỷ lệ với tiền, không phải bán kính.
 */
export interface Drawn { headline: string; body: ReactNode; beads: Record<string, [number, number]> }

interface Base {
  W: number; H: number;
  items: StageItem[];
  w: Words;
  tip: Tip;
  /** Chi (tăng là xấu) hay thu. */
  cost: boolean;
  /** Tên các tầng đang soi; rỗng = toàn bộ. */
  inside: string;
  /** "tháng 12" · "3 tháng". */
  period: string;
  month: string;
  hot: string | null;
}

const BEAD = 16;
const REST = "~";
/** Mục có ở tháng khác mà không có trong tháng đang xem. Không dùng chuỗi rỗng: đó là khoá của "chưa ghi". */
const ABSENT = "~~";
const cls = (hot: string | null, k: string) => `fs-mk ${hot === null ? "" : hot === k ? "hi" : "lo"}`;
const openable = (k: string) => (k === REST ? {} : { "data-open": k });
const pct = (a: number, b: number) => Math.round((a / b) * 100);

function nothing({ w, period, inside }: Base): Drawn {
  return { headline: inside ? w.t(`${inside}: nothing in ${period}`, `${inside}: ${period} chưa có khoản nào`) : w.t(`Nothing recorded in ${period}`, `${capital(period)} chưa có khoản nào`), body: null, beads: {} };
}

/** Hạt xếp hàng ở đầu khung, dùng làm chú giải cho 12 tháng và Lịch. */
function legend(items: StageItem[], W: number): Drawn["beads"] {
  const step = Math.min(44, (W - BEAD * 2) / Math.max(1, items.length - 1));
  return Object.fromEntries(items.map((i, n) => [i.key, [BEAD + n * step, BEAD] as [number, number]]));
}

export function ringChart(b: Base): Drawn {
  const { W, H, items, w, tip, cost, inside, period, hot } = b;
  const { t, money, full } = w;
  const pos = items.filter((i) => i.sum > 0);
  const total = pos.reduce((a, i) => a + i.sum, 0);
  if (!total) return nothing(b);
  const R = Math.min(W, H) / 2 - 20, S = 24, cx = W / 2, cy = H / 2;
  const cap = (S / 2 / R) * (180 / Math.PI);
  const at = (deg: number): [number, number] => [cx + R * Math.cos(((deg - 90) * Math.PI) / 180), cy + R * Math.sin(((deg - 90) * Math.PI) / 180)];
  const beads: Drawn["beads"] = {};
  const { arcs } = pos.reduce<{ from: number; arcs: ReactNode[] }>((acc, i) => {
    const len = (i.sum / total) * 360;
    const s0 = acc.from + cap + 1.6, s1 = Math.max(acc.from + len - cap - 1.6, s0 + 0.1);
    const common = { "data-k": i.key, ...openable(i.key), className: cls(hot, i.key), ...tip(tipOf(i.name, full(i.sum), `${pct(i.sum, total)}%`)) };
    if (len > 10) beads[i.key] = at(pos.length === 1 ? 0 : s0);
    let arc: ReactNode;
    if (pos.length === 1) arc = <circle key={i.key} {...common} cx={cx} cy={cy} r={R} fill="none" stroke={paint(i.look)} strokeWidth={S} />;
    else if (len < cap * 2 + 3.2) {
      const [x, y] = at(acc.from + len / 2);
      arc = <circle key={i.key} {...common} cx={x} cy={y} r={Math.max(2.5, (len / 360) * Math.PI * R - 1.5)} fill={paint(i.look)} />;
    } else {
      const [x0, y0] = at(s0), [x1, y1] = at(s1);
      arc = <path key={i.key} {...common} d={`M${x0} ${y0}A${R} ${R} 0 ${s1 - s0 > 180 ? 1 : 0} 1 ${x1} ${y1}`} fill="none" stroke={paint(i.look)} strokeWidth={S} strokeLinecap="round" />;
    }
    return { from: acc.from + len, arcs: [...acc.arcs, arc] };
  }, { from: 0, arcs: [] });

  const net = items.reduce((a, i) => a + i.sum, 0);
  const focus = pos.find((i) => i.key === hot);
  const [a, c] = pos;
  const whole = inside || (cost ? t("spending", "tiền chi") : t("income", "tiền thu"));
  const A = shortName(a.name), C = c && shortName(c.name);
  const headline = !c ? t(`${a.name}: ${money(a.sum)} in ${period}`, `${a.name}: ${money(a.sum)} trong ${period}`)
    : pos.length === 2 ? t(`${A} takes ${pct(a.sum, total)}% of ${whole}`, `${A} chiếm ${pct(a.sum, total)}% ${whole}`)
    : t(`${A} and ${C} take ${pct(a.sum + c.sum, total)}% of ${whole}`, `${A} và ${C} chiếm ${pct(a.sum + c.sum, total)}% ${whole}`);
  return {
    headline, beads,
    body: (
      <>
        <svg role="img" aria-label={pos.map((i) => `${i.name} ${pct(i.sum, total)}%`).join(", ")}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--trk)" strokeWidth={S} />
          {arcs}
        </svg>
        <div className="fs-center" aria-hidden>
          <b>{focus ? `${pct(focus.sum, total)}%` : money(net)}</b>
          <span>{focus ? focus.name : inside || `${cost ? t("spent in", "chi") : t("received in", "thu")} ${period}`}</span>
        </div>
      </>
    ),
  };
}

export function bubbleChart(b: Base): Drawn {
  const { W, H, items, w, tip, inside, period, hot } = b;
  const { t, money, full } = w;
  const pos = [...items].filter((i) => i.sum > 0).sort((x, y) => y.sum - x.sum);
  const total = pos.reduce((a, i) => a + i.sum, 0);
  if (!total) return nothing(b);
  const at = bubbles(pos.map((i) => i.sum), W, H);
  const beads: Drawn["beads"] = {};
  const body = (
    <svg role="img" aria-label={pos.map((i) => `${i.name} ${money(i.sum)}`).join(", ")}>
      {pos.map((i, n) => {
        const { x, y, r } = at[n];
        const roomy = r >= 42;
        if (roomy) beads[i.key] = [x, y - r * 0.44];
        else if (r >= 15) beads[i.key] = [x, y];
        const ink = inkOn(i.look);
        const solid = i.look.shade < 60 ? paint(i.look) : `color-mix(in srgb, ${paint(i.look)} var(--fs-deep), #000)`;
        return (
          <g key={i.key} data-k={i.key} {...openable(i.key)} className={cls(hot, i.key)} {...tip(tipOf(i.name, full(i.sum), `${pct(i.sum, total)}%`))}>
            <circle cx={x} cy={y} r={r} fill={solid} />
            {roomy && <text x={x} y={y + 16} textAnchor="middle" style={{ fill: ink, fontSize: r > 70 ? 25 : 17, fontWeight: 600 }}>{money(i.sum)}</text>}
            {roomy && i.name.length * 7.2 < r * 1.75 && <text x={x} y={y + (r > 70 ? 37 : 33)} textAnchor="middle" style={{ fill: ink }}>{i.name}</text>}
          </g>
        );
      })}
    </svg>
  );
  // "Mục khác" là phần gộp, không phải mục lớn nhất.
  const top = pos.find((i) => i.key !== REST) ?? pos[0];
  return { headline: `${inside ? `${inside}: ` : ""}${t(`${top.name} is the largest, ${money(top.sum)} in ${period}`, `${top.name} lớn nhất, ${money(top.sum)} trong ${period}`)}`, body, beads };
}

export function yearChart(b: Base & { months: string[]; rows: LedgerRow[]; dim: Dim; today: string; onMonth: (m: string) => void }): Drawn {
  const { W, H, items, w, tip, cost, inside, month, hot, months, rows, dim, today, onMonth } = b;
  const { t, money, full } = w;
  const owner = new Map(items.flatMap((i) => i.keys.map((k) => [k, i.key] as const)));
  const cols = months.map((m) => ({ m, total: 0, parts: new Map<string, number>() }));
  for (const r of rows) {
    const c = cols[months.indexOf(monthOf(r.date))];
    if (!c) continue;
    const k = owner.get(dimKey(dim, r)) ?? ABSENT;
    c.total += r.amount;
    c.parts.set(k, (c.parts.get(k) ?? 0) + r.amount);
  }
  const top = 84, floor = H - 26, slot = W / months.length, cw = Math.min(34, slot - 5);
  // Chồng chỉ gồm phần dương, nên cao nhất tính theo phần dương chứ không theo tổng ròng.
  const stack = (c: (typeof cols)[number]) => [...c.parts.values()].reduce((a, v) => a + Math.max(0, v), 0);
  const max = Math.max(1, ...cols.map(stack));
  const h = (v: number) => (v / max) * (floor - top);
  const thisMonth = monthOf(today);
  const start = cols.find((c) => c.parts.size > 0)?.m ?? month;
  const closed = cols.filter((c) => c.m >= start && c.m < thisMonth);
  const avg = closed.length > 1 ? closed.reduce((a, c) => a + c.total, 0) / closed.length : 0;
  const order = [...items.map((i) => ({ key: i.key, name: i.name, fill: paint(i.look) })), { key: ABSENT, name: t("Not in this month", "Mục không có trong tháng này"), fill: "var(--rg-5)" }];
  const known = cols.filter((c) => c.m >= start);
  const rank = [...known].sort((x, y) => y.total - x.total).findIndex((c) => c.m === month) + 1;
  const mine = cols.find((c) => c.m === month)!;
  const verb = cost ? t("spending", "chi") : t("income", "thu");
  const lead = inside ? `${inside}: ` : "";
  const M = inside ? w.month(month) : capital(w.month(month));
  const headline = !mine.total ? nothing(b).headline
    : known.length < 2 ? `${lead}${t(`${M} is the first month on record`, `${M} là tháng đầu tiên có số liệu`)}`
    : `${lead}${t(`${M} ranks ${rank} of ${known.length} for ${verb}`, `${M} ${verb} nhiều ${rank === 1 ? "nhất" : rank === 2 ? "thứ nhì" : `thứ ${rank}`} trong ${known.length} tháng`)}`;
  const avgLabel = `${t("Avg", "TB")} ${money(avg)}`;
  const selected = months.indexOf(month);
  const labelX = Math.min(Math.max(slot * (selected + 0.5), 35), W - 35);
  return {
    headline, beads: legend(items, W),
    body: (
      <svg role="group" aria-label={t("12 months, stacked", "12 tháng, xếp chồng")}>
        {cols.map((c, n) => {
          const x = slot * (n + 0.5) - cw / 2, on = c.m === month;
          const segs = order.reduce<{ y: number; out: ReactNode[] }>((acc, o) => {
            const v = c.parts.get(o.key) ?? 0;
            if (v <= 0 || h(v) < 1) return acc;
            const hh = Math.max(1.5, h(v) - 2.5);
            return {
              y: acc.y - h(v),
              out: [...acc.out, <rect key={o.key} data-k={o.key} className={cls(hot, o.key)} x={x} y={acc.y - hh} width={cw} height={hh} rx={Math.min(cw / 2, hh / 2, 11)} fill={o.fill} fillOpacity={on ? 1 : 0.5} {...tip(tipOf(`${o.name}, ${w.monthShort(c.m)}`, full(v), t(`Whole month ${full(c.total)}`, `Cả tháng ${full(c.total)}`)))} />],
            };
          }, { y: floor, out: [] });
          return (
            <g key={c.m} role="button" tabIndex={0} className="fs-col" aria-pressed={on} aria-label={`${w.monthYear(c.m)}: ${full(c.total)}`} onClick={() => onMonth(c.m)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMonth(c.m); } }}>
              <rect className="hit" x={slot * n} y={top - 40} width={slot} height={H - top + 40} rx={10} {...tip(tipOf(w.monthYear(c.m), full(c.total)))} />
              {segs.out}
              <text x={slot * (n + 0.5)} y={H - 5} textAnchor="middle" className={on ? "s" : ""}>{W < 440 ? Number(c.m.slice(5)) : w.monthShort(c.m)}</text>
            </g>
          );
        })}
        {avg > 0 && (
          <g pointerEvents="none">
            <line x1={0} x2={W} y1={floor - h(avg)} y2={floor - h(avg)} stroke="var(--ref)" strokeWidth={1.5} strokeDasharray="4 4" />
            <rect x={0} y={floor - h(avg) - 28} width={avgLabel.length * 7 + 20} height={24} rx={12} fill="var(--ref)" />
            <text x={10} y={floor - h(avg) - 11} style={{ fill: "var(--ref-ink)", fontWeight: 600 }}>{avgLabel}</text>
          </g>
        )}
        {mine.total > 0 && (
          <g pointerEvents="none">
            <rect x={labelX - 35} y={Math.max(floor - h(stack(mine)) - 36, 42)} width={70} height={28} rx={14} fill="var(--acc)" stroke="var(--vp-bg)" strokeWidth={2} />
            <text x={labelX} y={Math.max(floor - h(stack(mine)) - 36, 42) + 19} textAnchor="middle" style={{ fill: "var(--acc-ink)", fontWeight: 600 }}>{money(mine.total)}</text>
          </g>
        )}
      </svg>
    ),
  };
}

const HEAD_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const HEAD_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function calendarChart(b: Base & { rows: LedgerRow[]; dim: Dim; cutDay: number | null; day: number | null; look: LookOf; onDay: (d: number) => void }): Drawn {
  const { W, H, items, w, tip, cost, inside, month, hot, rows, dim, cutDay, day, look, onDay } = b;
  const { t, money, full } = w;
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const owner = new Map(items.flatMap((i) => i.keys.map((k) => [k, i.key] as const)));
  const days = Array.from({ length: count }, () => ({ sum: 0, ids: new Set<string>(), parts: new Map<string, number>() }));
  for (const r of rows) {
    const d = days[Number(r.date.slice(8)) - 1];
    const k = dimKey(dim, r);
    d.sum += r.amount;
    d.ids.add(r.id);
    d.parts.set(k, (d.parts.get(k) ?? 0) + r.amount);
  }
  const max = Math.max(1, ...days.map((d) => d.sum));
  const best = days.findIndex((d) => d.sum === max);
  const top = 66, cw = W / 7, ch = (H - top) / Math.ceil((count + offset) / 7);
  return {
    headline: best < 0 ? nothing(b).headline : `${inside ? `${inside}: ${t("day", "ngày")}` : t("Day", "Ngày")} ${best + 1} ${cost ? t("cost the most", "tốn nhiều nhất") : t("brought the most", "nhận nhiều nhất")}, ${money(max)}`,
    beads: legend(items, W),
    body: (
      <>
        {(w.vi ? HEAD_VI : HEAD_EN).map((d, i) => <span key={d} className="fs-wd" style={{ left: cw * i, width: cw }}>{d}</span>)}
        {days.map((d, i) => {
          const cell = i + offset;
          const lead = [...d.parts].sort((a, c) => c[1] - a[1])[0]?.[0];
          const size = d.sum > 0 ? Math.max(6, Math.sqrt(d.sum / max) * Math.min(cw, ch) * 0.8) : 0;
          const k = lead === undefined ? "" : owner.get(lead) ?? REST;
          return (
            <button key={i} type="button" className={`fs-day ${cutDay !== null && i + 1 > cutDay ? "later" : ""}`} data-k={k || undefined} disabled={!d.ids.size} aria-pressed={day === i + 1}
              aria-label={`${t("Day", "Ngày")} ${i + 1}: ${full(d.sum)}`} onClick={() => onDay(i + 1)}
              style={{ left: cw * (cell % 7) + 1, top: top + ch * Math.floor(cell / 7) + 1, width: cw - 2, height: ch - 2 }}
              {...tip(tipOf(`${i + 1}/${m}`, full(d.sum), t(`${d.ids.size} ${d.ids.size === 1 ? "entry" : "entries"}`, `${d.ids.size} khoản`)))}
            >
              {size > 0 && lead !== undefined && <i className={cls(hot, k)} style={{ width: size, height: size, background: paint(look(dim, lead)) }} />}
              <span>{i + 1}</span>
            </button>
          );
        })}
      </>
    ),
  };
}

export function compareChart(b: Base & { versus: string; comparable: boolean }): Drawn {
  const { W, H, items, w, tip, cost, inside, period, hot, versus, comparable } = b;
  const { t, money, full } = w;
  if (!comparable) return { headline: t("Not enough history to compare yet", "Chưa đủ dữ liệu cũ để so"), beads: {}, body: <p className="fs-empty mid">{t("Pick a nearer period or another comparison.", "Chọn khoảng ngắn hơn, hoặc mốc so khác.")}</p> };
  const list = items.map((i) => ({ ...i, d: i.sum - i.was })).filter((i) => Math.abs(i.d) >= 1000).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const max = Math.max(1, ...list.map((i) => Math.abs(i.d)));
  const rh = Math.min(52, (H - 28) / Math.max(1, list.length)), y0 = 26 + (H - 26 - rh * list.length) / 2, cx = W / 2, half = W / 2 - 86;
  const net = items.reduce((a, i) => a + i.sum - i.was, 0);
  const beads: Drawn["beads"] = {};
  const nameMax = Math.floor((W / 2 - 16) / 7.4);
  const short = (s: string) => (s.length > nameMax ? `${s.slice(0, nameMax - 1)}…` : s);
  const lead = inside ? `${inside}: ` : "";
  const say = Math.abs(net) < 10_000 ? t(`the same as ${versus}`, `bằng ${versus}`)
    : cost ? t(`${money(Math.abs(net))} ${net > 0 ? "more" : "less"} than ${versus}`, `chi ${net > 0 ? "thêm" : "bớt"} ${money(Math.abs(net))} so với ${versus}`)
    : t(`${money(Math.abs(net))} ${net > 0 ? "more" : "less"} than ${versus}`, `thu ${net > 0 ? "thêm" : "hụt"} ${money(Math.abs(net))} so với ${versus}`);
  const body = (
    <svg role="img" aria-label={list.map((i) => `${i.name} ${i.d > 0 ? "+" : "−"}${money(Math.abs(i.d))}`).join(", ") || say}>
      <text x={cx - 14} y={14} textAnchor="end">{t("less", "ít hơn")}</text>
      <text x={cx + 14} y={14}>{t("more", "nhiều hơn")}</text>
      <line x1={cx} x2={cx} y1={24} y2={H} stroke="var(--label3)" strokeWidth={1.5} strokeDasharray="1 5" strokeLinecap="round" />
      {list.map((i, n) => {
        const y = y0 + rh * (n + 0.5), sg = i.d > 0 ? 1 : -1, len = Math.max(20, (Math.abs(i.d) / max) * half), end = cx + sg * len;
        beads[i.key] = [end, y];
        return (
          <g key={i.key} data-k={i.key} {...openable(i.key)} className={cls(hot, i.key)} {...tip(tipOf(i.name, `${capital(period)}: ${full(i.sum)}`, `${capital(versus)}: ${full(i.was)}`))}>
            <rect x={Math.min(cx, end)} y={y - 16} width={len} height={32} rx={16} fill={i.d > 0 === cost ? "var(--bad)" : "var(--acc)"} fillOpacity={0.3} />
            <text className="s" x={end + sg * 22} y={y + 5} textAnchor={sg > 0 ? "start" : "end"}>{i.d > 0 ? "+" : "−"}{money(Math.abs(i.d))}</text>
            <text x={cx - sg * 12} y={y + 5} textAnchor={sg > 0 ? "end" : "start"}>{short(i.name)}</text>
          </g>
        );
      })}
    </svg>
  );
  return { headline: lead + (lead ? say : capital(say)), body, beads };
}

