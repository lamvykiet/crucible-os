"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowLeftRight, CalendarDays, ChartColumnStacked, ChevronDown, CircleDashed, Bubbles, type LucideIcon } from "lucide-react";
import { GlassCard, Segmented } from "@/components/charts/GlassCard";
import {
  chartMonths, dimKey, DIMS, drill, matcher, monthOf, monthsBack, slice, startQuery, transactionsOf, undrill,
  type Against, type Dim, type LedgerRow, type Query, type Side, type Span, type View,
} from "@/lib/explore";
import type { ExploreBook } from "@/lib/useExplore";
import NumberTable from "./NumberTable";
import { lookStyle, Mark, OTHER_LOOK, Tile, useLook, type Look } from "./look";
import { bubbleChart, calendarChart, compareChart, ringChart, yearChart, type Drawn } from "./stageCharts";
import { tipOf, useTip } from "./tip";
import { capital, useWidth, type Words } from "./words";

/**
 * Khung PHÂN TÍCH của Thu nhập và Chi tiêu (duyệt 25/12/2026, demo `thiet-ke/finance-2027/`):
 * chiều × khoảng × mốc so × năm kiểu nhìn, bấm một mục để soi sâu. Mỗi mục có MỘT hạt
 * icon; đổi kiểu nhìn thì hạt trượt sang chỗ mới, nên mắt không mất dấu mục đang theo.
 * Phép tính ở `src/lib/explore.ts`, hình ở `stageCharts.tsx`, màu ở `look.tsx`.
 */
const VIEWS: [View, LucideIcon][] = [["ring", CircleDashed], ["bubble", Bubbles], ["year", ChartColumnStacked], ["calendar", CalendarDays], ["compare", ArrowLeftRight]];
const MAX_ITEMS = 8;
export const REST = "~";
const SPARK = 6;
const MANY = 200;

export interface StageItem { key: string; keys: string[]; name: string; look: Look; sum: number; was: number; count: number; spark: number[] }

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label className="fs-pick">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <ChevronDown aria-hidden />
    </label>
  );
}

/** Dải cuộn ngang trên điện thoại: mục đang chọn luôn nằm trong tầm nhìn. */
function Strip({ dep, children }: { dep: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!box || !on) return;
    const a = on.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.left < b.left + 18 || a.right > b.right - 18) box.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  }, [dep]);
  return <div className="fs-strip" ref={ref}>{children}</div>;
}

export default function Stage({ side, book, month, today, words: w, onMonth, action }: {
  side: Side;
  book: ExploreBook;
  month: string;
  today: string;
  words: Words;
  onMonth: (m: string) => void;
  /** Nút thêm ở đáy thẻ. */
  action?: ReactNode;
}) {
  const { t, money, full, keyName, dimName } = w;
  const cost = side === "out";
  const [q, setQ] = useState<Query>(() => startQuery(side));
  const [pickedDay, setPickedDay] = useState<{ month: string; day: number } | null>(null);
  const [listing, setListing] = useState<"items" | "tx">("items");
  const [hot, setHot] = useState<string | null>(null);
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const back = useRef<HTMLButtonElement>(null);
  const [steps, setSteps] = useState(0);
  /** Kiểu nhìn trước khi khung tự nhảy sang 12 tháng ở tầng cuối, để quay lại đúng chỗ. */
  const [leafFrom, setLeafFrom] = useState<View | null>(null);
  // Mục vừa bấm biến mất khi soi sâu: đưa tiêu điểm tới nút quay lại, đừng để rơi về đầu trang.
  useEffect(() => { if (steps) back.current?.focus({ preventScroll: true }); }, [steps]);

  // Lịch chỉ nói về một tháng; 12 tháng có trục riêng của nó.
  const spanless = q.view === "calendar" || q.view === "year";
  const day = q.view === "calendar" && pickedDay?.month === month ? pickedDay.day : null;
  const s = useMemo(() => slice(book.rows, side, spanless ? { ...q, span: "1" } : q, month, today), [book.rows, side, q, spanless, month, today]);
  const look = useLook(book.rows, side, book.accounts, w.vi);

  const items = useMemo((): StageItem[] => {
    const match = matcher(side, q.filters);
    const months = monthsBack(month, SPARK);
    const spark = new Map<string, number[]>();
    for (const r of book.rows) {
      const i = months.indexOf(monthOf(r.date));
      if (i < 0 || !match(r)) continue;
      const k = dimKey(q.dim, r);
      const v = spark.get(k) ?? new Array<number>(SPARK).fill(0);
      v[i] += r.amount;
      spark.set(k, v);
    }
    const none = new Array<number>(SPARK).fill(0);
    const all = s.items.map((i): StageItem => ({
      key: i.key, keys: [i.key], name: keyName(side, q.dim, i.key), look: look(q.dim, i.key), sum: i.sum, was: i.was, count: i.count, spark: spark.get(i.key) ?? none,
    }));
    if (all.length <= MAX_ITEMS) return all;
    const rest = all.slice(MAX_ITEMS - 1);
    return [...all.slice(0, MAX_ITEMS - 1), {
      key: REST, keys: rest.map((r) => r.key), name: t(`${rest.length} others`, `${rest.length} mục khác`), look: OTHER_LOOK,
      sum: rest.reduce((a, r) => a + r.sum, 0), was: rest.reduce((a, r) => a + r.was, 0), count: rest.reduce((a, r) => a + r.count, 0),
      spark: none.map((_, i) => rest.reduce((a, r) => a + r.spark[i], 0)),
    }];
  }, [s.items, book.rows, side, q.dim, q.filters, month, look]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (next: Partial<Query>) => { setQ((c) => ({ ...c, ...next })); setHot(null); };
  const open = (key: string) => {
    if (key === REST) return;
    let next = drill(side, q, key);
    // Nhóm chưa ghi nhóm phụ nào thì đi thẳng tới nơi chi, đỡ một bước chỉ có một mục.
    if (next.dim === "sub" && !next.filters.some((f) => f[0] === "who") && new Set(s.rows.filter(matcher(side, next.filters)).map((r) => r.sub)).size <= 1) next = { ...next, dim: "who" };
    // Đã tới một nơi chi: xem nó qua các tháng, và từng khoản ở bên cạnh.
    if (q.dim === "who") {
      if (q.view === "ring" || q.view === "bubble") {
        next = { ...next, view: "year" };
        setLeafFrom(q.view);
      }
      setListing("tx");
    }
    setQ(next);
    setHot(null);
    setSteps((n) => n + 1);
  };
  const up = () => {
    setQ({ ...undrill(q, q.filters.length - 1), view: leafFrom && q.view === "year" ? leafFrom : q.view });
    setLeafFrom(null);
    setListing("items");
    setHot(null);
  };

  const path = q.filters.map(([d, k]) => keyName(side, d, k));
  const inside = path.at(-1) ?? "";
  const period = s.months.length === 1 ? w.month(month) : t(`${s.months.length} months`, `${s.months.length} tháng`);
  const H = W < 440 ? 340 : 380;
  const base = { W, H, items, w, tip, cost, inside, period, month, hot };
  let drawn: Drawn | null = null;
  if (W > 0) {
    if (q.view === "ring") drawn = ringChart(base);
    else if (q.view === "bubble") drawn = bubbleChart(base);
    else if (q.view === "year") drawn = yearChart({ ...base, months: chartMonths(month, today), rows: book.rows.filter(matcher(side, q.filters)), dim: q.dim, today, onMonth });
    else if (q.view === "calendar") drawn = calendarChart({ ...base, rows: s.rows, dim: q.dim, cutDay: s.cutDay, day, look, onDay: (d) => setPickedDay(d === day ? null : { month, day: d }) });
    else drawn = compareChart({ ...base, versus: w.versus(s), comparable: s.comparable });
  }

  const showTx = listing === "tx" || day !== null;
  const txRows = day === null ? s.rows : s.rows.filter((r) => Number(r.date.slice(8)) === day);
  const used = new Set(q.filters.map((f) => f[0]));
  const lit = (k: string) => (hot === null ? "" : hot === k ? "hi" : "lo");
  const positive = items.reduce((a, i) => a + Math.max(0, i.sum), 0);

  return (
    <GlassCard className="fs-stage">
      <div className="fs-hd">
        <h2 className="fs-h" aria-live="polite">{drawn?.headline ?? " "}</h2>
        <Strip dep={q.view}>
          <div className="c-seg fs-views" role="group" aria-label={t("How to look at it", "Kiểu biểu đồ")}>
            {VIEWS.map(([v, Icon]) => (
              <button key={v} type="button" className={`c-seg-opt ${v === q.view ? "active" : ""}`} aria-pressed={v === q.view} aria-label={w.views[v]} onClick={() => set({ view: v })}>
                <Icon aria-hidden /><span>{w.views[v]}</span>
              </button>
            ))}
          </div>
        </Strip>
      </div>
      <div className="fs-ctl">
        <Strip dep={q.dim}>
          <Segmented<Dim> value={q.dim} onChange={(dim) => { set({ dim }); setListing("items"); }} label={t("Break down by", "Xem theo")} options={DIMS[side].filter((d) => !used.has(d)).map((d) => ({ value: d, label: dimName(side, d) }))} />
        </Strip>
        <div className="fs-picks">
          {!spanless && (
            <Pick<Span> label={t("Period", "Khoảng")} value={q.span} onChange={(span) => set({ span })} options={(["1", "3", "6", "y", "12"] as Span[]).map((x) => [x, w.spans(t("1 month", "1 tháng"))[x]])} />
          )}
          <Pick<Against> label={t("Against", "So với")} value={q.against} onChange={(against) => set({ against })} options={(Object.entries(w.againsts(spanless || q.span === "1")) as [Against, string][])} />
        </div>
      </div>
      {q.filters.length > 0 && (
        <div className="fs-crumb">
          <button ref={back} type="button" onClick={up}><ArrowLeft aria-hidden />{t("Back", "Quay lại")}</button>
          <span>{path.join(", ")}</span>
        </div>
      )}

      <div className="fs-split">
        <div className="fs-plot" ref={ref} style={{ height: H }} onPointerLeave={() => setHot(null)}>
          {/* `key`: đổi kiểu nhìn hay tầng soi thì hình cũ nhường chỗ, hạt thì giữ nguyên và trượt. */}
          <div className="fs-canvas" key={`${q.view}|${q.dim}|${q.filters.length}`}
            onPointerOver={(e) => setHot((e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k ?? null)}
            onClick={(e) => { const k = (e.target as Element).closest<HTMLElement>("[data-open]")?.dataset.open; if (k !== undefined) open(k); }}
          >
            {drawn?.body}
          </div>
          {W > 0 && items.map((i) => {
            const at = drawn?.beads[i.key];
            const style: CSSProperties = { ...lookStyle(i.look), left: at?.[0] ?? W / 2, top: at?.[1] ?? H / 2 };
            return (
              <button key={i.key} type="button" className={`fs-bead ${at ? lit(i.key) : "off"}`} style={style} tabIndex={at && i.key !== REST ? 0 : -1} aria-hidden={!at}
                aria-label={`${i.name}, ${full(i.sum)}`} onClick={() => open(i.key)} onFocus={() => setHot(i.key)} onBlur={() => setHot(null)} onPointerEnter={() => setHot(i.key)}
                {...tip(tipOf(i.name, full(i.sum)))}
              >
                <Mark look={i.look} />
              </button>
            );
          })}
        </div>

        <div className="fs-side">
          <div className="fs-side-hd">
            <Segmented value={showTx ? "tx" : "items"} onChange={(v) => { setListing(v); if (v === "items") setPickedDay(null); }} label={t("List", "Danh sách")}
              options={[{ value: "items", label: dimName(side, q.dim) }, { value: "tx", label: t("Entries", "Từng khoản") }]} />
            <p>
              {showTx
                ? t(`${day === null ? capital(period) : `Day ${day}`}, ${full(txRows.reduce((a, r) => a + r.amount, 0))}`, `${day === null ? capital(period) : `Ngày ${day}`}, ${full(txRows.reduce((a, r) => a + r.amount, 0))}`)
                : s.comparable ? t(`Change against ${w.versus(s)}`, `Chênh lệch so với ${w.versus(s)}`) : t("Last 6 months in the small columns", "Cột nhỏ là 6 tháng gần nhất")}
            </p>
          </div>
          {showTx ? (
            <Entries key={`${day}|${path.join("|")}|${period}`} rows={txRows} side={side} words={w} accounts={book.accounts} lookGroup={(r) => look(cost ? "group" : "source", dimKey(cost ? "group" : "source", r))} />
          ) : (
            <ul className="fs-rows" onPointerLeave={() => setHot(null)}>
              {items.map((i) => {
                const d = i.sum - i.was;
                const same = Math.abs(d) < 10_000;
                const top = Math.max(1, ...i.spark);
                return (
                  <li key={i.key}>
                    <button type="button" className={`fs-row ${lit(i.key)}`} style={lookStyle(i.look)} disabled={i.key === REST} onClick={() => open(i.key)} onPointerEnter={() => setHot(i.key)}>
                      <Tile look={i.look} />
                      <span className="a"><b>{i.name}</b><span>{i.sum > 0 && positive > 0 ? `${Math.round((i.sum / positive) * 100)}%, ` : ""}{t(`${i.count} ${i.count === 1 ? "entry" : "entries"}`, `${i.count} khoản`)}</span></span>
                      <span className="mini" aria-hidden>{i.spark.map((v, j) => <i key={j} style={{ height: `${(Math.max(0, v) / top) * 100}%` }} />)}</span>
                      <span className="z">
                        <b>{money(i.sum)}</b>
                        {s.comparable && <span className={same ? "" : d > 0 === cost ? "b" : "g"}>{same ? t("no change", "không đổi") : `${d > 0 ? "▲" : "▼"} ${money(Math.abs(d))}`}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
              {items.length === 0 && <li className="fs-empty">{t(`Nothing recorded for ${period}.`, `Chưa ghi khoản nào trong ${period}.`)}</li>}
            </ul>
          )}
        </div>
      </div>

      {(items.length > 0 || action) && (
        <div className="fs-foot">
          {items.length > 0 && (
            <NumberTable
              words={w}
              head={[dimName(side, q.dim), capital(period), ...(s.comparable ? [t("Then", "Kỳ so"), t("Change", "Chênh")] : []), t("Entries", "Số khoản"), t("Average", "Trung bình")]}
              rows={s.items.map((r) => [
                keyName(side, q.dim, r.key), full(r.sum), ...(s.comparable ? [full(r.was), `${r.sum > r.was ? "+" : ""}${full(r.sum - r.was)}`] : []), r.count, r.count ? full(r.sum / r.count) : "0",
              ])}
            />
          )}
          {action}
        </div>
      )}
      {layer}
    </GlassCard>
  );
}

/** Các giao dịch làm nên con số đang xem. */
function Entries({ rows, side, words: w, accounts, lookGroup }: { rows: LedgerRow[]; side: Side; words: Words; accounts: Record<string, string>; lookGroup: (r: LedgerRow) => Look }) {
  const { t, full, keyName, label } = w;
  const [big, setBig] = useState(false);
  const list = useMemo(() => {
    const l = transactionsOf(rows);
    return big ? l.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) : l.sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, big]);
  const years = new Set(list.map((r) => r.date.slice(0, 4))).size > 1;
  return (
    <>
      {list.length > 1 && (
        <button type="button" className="fs-order" onClick={() => setBig(!big)}>{big ? t("Largest first. Show newest first", "Đang xếp lớn nhất trước. Đổi sang mới nhất") : t("Newest first. Show largest first", "Đang xếp mới nhất trước. Đổi sang lớn nhất")}</button>
      )}
      <ul className="fs-rows">
        {list.slice(0, MANY).map((r) => (
          <li key={r.id}>
            <div className="fs-row tx">
              <Tile look={lookGroup(r)} />
              <span className="a">
                <b>{keyName(side, "who", r.who)}</b>
                <span>{[`${r.date.slice(8)}/${r.date.slice(5, 7)}${years ? `/${r.date.slice(2, 4)}` : ""}`, label(r.sub || r.group), r.kind === "refund" && t("refund", "hoàn tiền"), ...r.projects.map((p) => t(`project ${p}`, `dự án ${p}`))].filter(Boolean).join(", ")}</span>
              </span>
              <span className="z">
                <b>{side === "in" || r.kind === "refund" ? "+" : "−"}{full(Math.abs(r.amount))}</b>
                <span>{Math.abs(r.amount) < r.whole ? t(`of ${full(r.whole)}`, `trong ${full(r.whole)}`) : accounts[r.account] ?? ""}</span>
              </span>
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="fs-empty">{t("No entries here.", "Không có khoản nào.")}</li>}
      </ul>
      {list.length > MANY && <p className="fs-sub">{t(`Showing ${MANY} of ${list.length}. The rest is in History.`, `Đang hiện ${MANY}/${list.length} khoản. Phần còn lại ở tab Lịch sử.`)}</p>}
    </>
  );
}

