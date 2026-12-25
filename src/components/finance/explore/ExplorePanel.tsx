"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { CardHead, GlassCard, Segmented } from "@/components/charts/GlassCard";
import { Delta } from "@/components/charts/ChartCard";
import { pctChange } from "@/lib/viz";
import { en } from "@/lib/plural";
import {
  DIMS, drill, moneyOnly, slice, startQuery, transactionsOf, undrill,
  type Against, type Dim, type Measure, type Query, type Side, type Span, type View,
} from "@/lib/explore";
import type { BudgetLine, ExploreBook } from "@/lib/useExplore";
import { cumView, heatView, rankView, timeView, whyView } from "./views";
import { NumberTable } from "./MonthBars";
import { useWidth, type Words } from "./words";

/**
 * Bảng PHÂN TÍCH: thay cho các biểu đồ rời của Tổng quan, Thu nhập, Chi tiêu.
 * Chọn chiều × khoảng × mốc so × thước đo × cách xem; bấm một dòng để soi sâu.
 * Toàn bộ phép tính ở `src/lib/explore.ts`; ở đây chỉ có điều khiển và chữ.
 */
type Preset = [string, Partial<Query>];
function presets(side: Side, t: Words["t"]): Preset[] {
  return side === "out"
    ? [
        [t("Why did spending change?", "Vì sao chi thay đổi?"), { dim: "group", view: "why", span: "1", against: "prev" }],
        [t("Where did 12 months go?", "12 tháng qua tiền đi đâu?"), { dim: "who", view: "rank", span: "12", against: "none" }],
        [t("Which groups swing by month?", "Nhóm nào lên xuống theo tháng?"), { dim: "group", view: "heat", span: "12", against: "none" }],
        [t("Which weekday costs most?", "Hay chi vào thứ mấy?"), { dim: "dow", view: "rank", span: "3", against: "none" }],
        [t("Many small or a few big?", "Nhiều khoản nhỏ hay ít khoản lớn?"), { dim: "size", view: "rank", span: "3", against: "none" }],
        [t("What do projects cost?", "Dự án tốn vào đâu?"), { dim: "who", view: "rank", span: "6", against: "none", filters: [["scope", "project"]] }],
      ]
    : [
        [t("Why did income change?", "Vì sao thu thay đổi?"), { dim: "source", view: "why", span: "1", against: "prev" }],
        [t("Which source is steady?", "Nguồn nào đều, nguồn nào thất thường?"), { dim: "source", view: "time", span: "12", against: "none" }],
        [t("Who paid the most this year?", "Ai trả nhiều nhất năm nay?"), { dim: "who", view: "rank", span: "y", against: "none" }],
        [t("Faster or slower than before?", "Đang thu nhanh hay chậm hơn trước?"), { dim: "source", view: "cum", span: "6", against: "prev" }],
        [t("Who paid in which month?", "Tháng nào có tiền từ ai?"), { dim: "who", view: "heat", span: "12", against: "none" }],
      ];
}
const same = (a: Query, b: Query) => JSON.stringify([a.dim, a.view, a.span, a.against, a.measure, a.filters]) === JSON.stringify([b.dim, b.view, b.span, b.against, b.measure, b.filters]);

/** Dải cuộn ngang: mục đang chọn luôn nằm trong tầm nhìn. */
function useReveal(dep: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!box || !on) return;
    const a = on.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.left < b.left + 18 || a.right > b.right - 18) box.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  }, [dep]);
  return ref;
}

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label className="fx-sel">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export default function ExplorePanel({ book, month, today, words, side: fixed, budgets, transactions = false, action }: {
  book: ExploreBook;
  month: string;
  today: string;
  words: Words;
  /** Bỏ trống = có công tắc Chi tiêu / Thu nhập (Tổng quan). */
  side?: Side;
  /** Ngân sách chi của tháng đang xem. */
  budgets: BudgetLine[] | null | undefined;
  /** Kèm thẻ các giao dịch làm nên con số đang xem. */
  transactions?: boolean;
  /** Nút thêm ở đầu thẻ giao dịch. */
  action?: ReactNode;
}) {
  const w = words;
  const { t, money, full, keyName, dimName } = w;
  const [picked, setPicked] = useState<Side>("out");
  const side = fixed ?? picked;
  const [queries, setQueries] = useState<Record<Side, Query>>(() => ({ in: startQuery("in"), out: startQuery("out") }));
  const q = queries[side];
  const root = useRef<HTMLDivElement>(null);
  const [bodyRef, W] = useWidth<HTMLDivElement>();
  const [drills, setDrills] = useState(0);
  useEffect(() => {
    // Dòng vừa bấm biến mất: đưa tiêu điểm tới bộ lọc vừa thêm, không để rơi về đầu trang.
    if (drills) root.current?.querySelector<HTMLElement>(".fx-crumb button:last-of-type")?.focus({ preventScroll: true });
  }, [drills]);
  const set = (next: Partial<Query>) => setQueries((all) => ({ ...all, [side]: { ...all[side], ...next } }));

  const s = useMemo(() => slice(book.rows, side, q, month, today), [book.rows, side, q, month, today]);
  const onPick = (key: string) => {
    set(drill(side, q, key));
    setDrills((n) => n + 1);
  };
  const principalOf = (group: string) => book.rows.reduce((a, r) => (r.kind === "principal" && r.group === group && r.date.startsWith(month) ? a + r.amount : a), 0);

  const ctx = { s, w, onPick };
  const v =
    q.view === "rank" ? rankView(ctx, budgets, principalOf)
    : q.view === "why" ? whyView(ctx)
    : q.view === "time" ? timeView(ctx, W || 300)
    : q.view === "cum" ? cumView(ctx, W || 300, book.rows)
    : heatView(ctx);

  const list = presets(side, t);
  const active = list.findIndex(([, p]) => same(q, { ...startQuery(side), ...p }));
  const chips = useReveal(`${side}|${active}`);
  const viewsRef = useReveal(`${side}|${q.view}`);
  const heat = `${q.view}|${side}|${s.months.length}|${q.dim}|${W > 0}`;
  useEffect(() => {
    // Bản đồ nhiệt mở ở tháng mới nhất: trên điện thoại các tháng gần đây nằm ngoài khung.
    const el = root.current?.querySelector<HTMLElement>(".fx-scroll[data-end]");
    if (el) el.scrollLeft = el.scrollWidth;
  }, [heat]);

  const used = new Set(q.filters.map((f) => f[0]));
  const top3 = [...s.items].sort((a, b) => b.sum - a.sum).slice(0, 3).reduce((a, r) => a + r.sum, 0);
  const many = s.items.length > 3;

  return (
    <>
      <GlassCard className="fx fx-panel">
        <div ref={root}>
          <CardHead
            serif
            wrap
            title={side === "in" ? t("Income analysis", "Phân tích thu nhập") : t("Spending analysis", "Phân tích chi tiêu")}
            actions={!fixed && (
              <Segmented<Side>
                value={side}
                onChange={setPicked}
                label={t("Side", "Thu hay chi")}
                options={[{ value: "out", label: t("Spending", "Chi tiêu") }, { value: "in", label: t("Income", "Thu nhập") }]}
              />
            )}
          />
          <div className="fx-strip" role="group" aria-label={t("Quick questions", "Câu hỏi nhanh")} ref={chips}>
            {list.map(([name, p], i) => (
              <button key={name} type="button" className="fx-chip" aria-pressed={i === active} onClick={() => setQueries((all) => ({ ...all, [side]: { ...startQuery(side), ...p } }))}>{name}</button>
            ))}
          </div>
          <div className="fx-strip" ref={viewsRef}>
            <Segmented<View> value={q.view} onChange={(view) => set({ view })} label={t("How to look at it", "Cách xem")} options={(Object.keys(w.views) as View[]).map((x) => ({ value: x, label: w.views[x] }))} />
          </div>
          <div className="fx-sels">
            {q.view !== "cum" && (
              <Pick<Dim> label={t("Break down by", "Xem theo")} value={q.dim} onChange={(dim) => set({ dim })} options={DIMS[side].filter((d) => !used.has(d)).map((d) => [d, dimName(side, d)])} />
            )}
            <Pick<Span> label={t("Period", "Khoảng")} value={q.span} onChange={(span) => set({ span })} options={(["1", "3", "6", "y", "12"] as Span[]).map((x) => [x, w.spans(month === today.slice(0, 7) ? t("This month", "Tháng này") : `${t("Month", "Tháng")} ${w.monthYear(month)}`)[x]])} />
            <Pick<Against> label={t("Compare with", "So với")} value={q.against} onChange={(against) => set({ against })} options={(Object.keys(w.againsts) as Against[]).map((x) => [x, w.againsts[x]])} />
            {!moneyOnly(q.view) && (
              <Pick<Measure> label={t("Measure", "Đo bằng")} value={q.measure} onChange={(measure) => set({ measure })} options={(Object.keys(w.measures) as Measure[]).map((x) => [x, w.measures[x]])} />
            )}
          </div>
          {q.filters.length > 0 && (
            <div className="fx-crumb">
              <span>{t("Looking inside:", "Đang soi:")}</span>
              {q.filters.map(([d, k], i) => (
                <button key={d} type="button" aria-label={t(`Remove filter ${keyName(side, d, k)}`, `Bỏ lọc ${keyName(side, d, k)}`)} onClick={() => setQueries((all) => ({ ...all, [side]: undrill(q, i) }))}>
                  <span>{dimName(side, d)}: <b>{keyName(side, d, k)}</b></span><X size={14} aria-hidden />
                </button>
              ))}
            </div>
          )}

          <dl className="fx-kp">
            <div><dt>{side === "in" ? t("Income", "Tổng thu") : t("Spending", "Tổng chi")}, {w.spanText(s.months)}</dt><dd>{money(s.total)}</dd></div>
            <div>
              <dt>{s.comparable ? t(`Against ${w.versus(s)}`, `So với ${w.versus(s)}`) : t("Comparison", "So với mốc")}</dt>
              <dd>{!s.comparable ? "—" : s.totalBefore ? <Delta pct={pctChange(s.total, s.totalBefore)} upIsGood={side === "in"} /> : t("nothing then", "kỳ trước không có")}</dd>
            </div>
            <div><dt>{t("Entries, average each", "Số lần, trung bình mỗi lần")}</dt><dd>{s.count} · {s.count ? money(s.total / s.count) : "0"}</dd></div>
            <div>
              <dt>{many ? t("Top 3 take", "3 mục lớn nhất") : t("Items", "Số mục")}</dt>
              <dd>{many ? `${s.total > 0 ? Math.round((top3 / s.total) * 100) : 0}%` : s.items.filter((r) => r.sum).length}</dd>
            </div>
          </dl>
          {q.against !== "none" && !s.comparable && s.first && (
            <p className="fx-warn">
              {t(`Cannot compare: that needs records from ${w.monthYear(s.againstMonths[0])}, and yours start in ${w.monthYear(s.first)}.`,
                `Chưa so được: mốc này cần dữ liệu từ ${w.monthYear(s.againstMonths[0])}, mà sổ ${side === "in" ? "thu" : "chi"} bắt đầu từ ${w.monthYear(s.first)}.`)}
            </p>
          )}
          <h3 className="fx-ans" aria-live="polite">{v.headline}</h3>
          <p className="fx-sub">{v.how}</p>
          <div ref={bodyRef}>{v.body}</div>
          {s.items.length > 0 && (
            <NumberTable
              words={w}
              head={[dimName(side, q.dim), t("This period", "Kỳ này"), ...(s.comparable ? [t("Then", "Kỳ so"), t("Change", "Chênh")] : []), t("Share", "Tỷ trọng"), t("Entries", "Số lần"), t("Average", "TB mỗi lần")]}
              rows={s.items.map((r) => [
                keyName(side, q.dim, r.key), full(r.sum),
                ...(s.comparable ? [full(r.wasSum), `${r.sum > r.wasSum ? "+" : ""}${full(r.sum - r.wasSum)}`] : []),
                `${s.total > 0 ? Math.round((r.sum / s.total) * 100) : 0}%`, r.count, r.count ? money(r.sum / r.count) : "0",
              ])}
            />
          )}
        </div>
      </GlassCard>
      {/* `key`: đổi lát cắt thì danh sách gấp lại. */}
      {transactions && <Behind key={JSON.stringify([q, month])} rows={s.rows} side={side} words={w} accounts={book.accounts} context={[...q.filters.map(([d, k]) => keyName(side, d, k)), w.spanText(s.months)].join(" · ")} action={action} />}
    </>
  );
}

const FEW = 5;
const MANY = 200;
function Behind({ rows, side, words: w, accounts, context, action }: {
  rows: ReturnType<typeof slice>["rows"]; side: Side; words: Words; accounts: Record<string, string>; context: string; action?: ReactNode;
}) {
  const { t, full, keyName, label } = w;
  const [order, setOrder] = useState<"new" | "big">("new");
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const l = transactionsOf(rows);
    return order === "big" ? l.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) : l.sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, order]);
  const refunds = list.filter((r) => r.kind === "refund").length;
  const shown = list.slice(0, all ? MANY : FEW);
  return (
    <GlassCard className="fx">
      <CardHead
        wrap
        title={<span className="fx-h3">{t(`${en(list.length, "entry makes", "entries make")} up that number`, `${list.length} khoản làm nên con số trên`)}{refunds > 0 && t(` (${en(refunds, "refund")})`, ` (có ${refunds} khoản hoàn tiền)`)}</span>}
        subtitle={context}
        actions={
          <>
            {action}
            <Segmented value={order} onChange={setOrder} label={t("Order", "Thứ tự")} options={[{ value: "new", label: t("Newest", "Mới nhất") }, { value: "big", label: t("Largest", "Lớn nhất") }]} />
          </>
        }
      />
      <ul className="fx-rows tx">
        {shown.map((r) => (
          <li key={r.id} className="fx-tx">
            <span className="dt">{r.date.slice(8)}/{r.date.slice(5, 7)}{r.date.slice(0, 4) !== rows[0].date.slice(0, 4) && `/${r.date.slice(2, 4)}`}</span>
            <b>{keyName(side, "who", r.who)}</b>
            <span className="am">{side === "in" || r.kind === "refund" ? "+" : "−"}{full(Math.abs(r.amount))}</span>
            <span className="t2">
              {[label(r.group), r.sub && label(r.sub), accounts[r.account], r.kind === "refund" && t("refund", "hoàn tiền")].filter(Boolean).join(" · ")}
              {r.projects.map((p) => <span key={p} className="tag">{t(`Project: ${p}`, `Dự án ${p}`)}</span>)}
              {Math.abs(r.amount) < r.whole && <span className="tag">{t(`part of ${full(r.whole)}`, `một phần của ${full(r.whole)}`)}</span>}
            </span>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="fx-sub">{t("No entries here.", "Không có khoản nào.")}</p>}
      {list.length > FEW && (
        <button type="button" className="c-btn c-btn-secondary min-h-11 mt-4 self-start" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("Show fewer", "Thu gọn") : t(`Show ${Math.min(MANY, list.length)} entries`, `Xem ${Math.min(MANY, list.length)} khoản`)}
        </button>
      )}
    </GlassCard>
  );
}
