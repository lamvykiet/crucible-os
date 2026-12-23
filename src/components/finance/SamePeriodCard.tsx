"use client";

import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { compactMoney, formatVND } from "@/lib/formatMoney";
import { dm } from "@/lib/dayNav";
import { todayLocalIso } from "@/lib/localDate";
import { VIZ, pctChange } from "@/lib/viz";
import { useSamePeriod, type PeriodSide } from "@/lib/useSamePeriod";
import ChartCard, { Delta, SeriesKey } from "@/components/charts/ChartCard";
import { RankList, type RankRow } from "@/components/charts/RankBar";

// Chi tiêu của một ngày / một tuần tới hôm nay, đặt cạnh CÙNG KỲ THÁNG TRƯỚC
// (chủ dự án 07/12/2026: "ở cả hai phần đều phải so sánh với cùng kỳ tháng trước").
// Nguồn: api/finance/same-period — lùi đúng một tháng, ngày không tồn tại thì kẹp
// về cuối tháng.
//
// Theo docs/bieu-do.md: tiêu đề là câu kết luận; theo nhóm là cột ngang xếp hạng,
// thanh = kỳ này, vạch dọc = cùng kỳ tháng trước (bullet). Nhóm thay đổi nhiều nhất
// mang màu nhấn, còn lại xám.

const MAX_ROWS = 6;

export const span = (s: PeriodSide) =>
  s.from === s.to
    ? dm(s.from)
    : s.from.slice(5, 7) === s.to.slice(5, 7)
      ? `${s.from.slice(8, 10)}–${dm(s.to)}`
      : `${dm(s.from)}–${dm(s.to)}`;

export default function SamePeriodCard({
  from,
  to,
  kind,
  refreshKey = 0,
}: {
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD (tính cả ngày này) */
  to: string;
  /** "day": một ngày · "week": từ thứ Hai tới hôm nay */
  kind: "day" | "week";
  refreshKey?: number;
}) {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const { label } = useCategories("Expense");
  const { ready, failed } = useSamePeriod(from, to, refreshKey);

  const money = (n: number) => compactMoney(n, vi);
  // Chỉ gọi là "Hôm nay / Tuần này" khi đúng là vậy: thẻ này đi theo nút ‹ ›.
  const today = todayLocalIso();
  const subject =
    kind === "day"
      ? from === today ? t("Today", "Hôm nay") : t(dm(from), `Ngày ${dm(from)}`)
      : to >= today ? t("This week", "Tuần này") : t(`Week ${dm(from)}–${dm(to)}`, `Tuần ${dm(from)}–${dm(to)}`);
  const prevName =
    kind === "day"
      ? t("the same day last month", "cùng ngày tháng trước")
      : t("the same days last month", "cùng kỳ tháng trước");

  // --- Câu kết luận ---------------------------------------------------------
  let headline = `${subject} · ${t("vs last month", "so cùng kỳ tháng trước")}`;
  let pct: number | null = null;
  if (ready) {
    const { cur, prev } = ready;
    const p = span(prev);
    pct = pctChange(cur.total, prev.total);
    headline =
      cur.total <= 0 && prev.total <= 0
        ? t(`${subject}: nothing spent — nor on ${p}`, `${subject} chưa chi — ${p} cũng không chi khoản nào`)
        : cur.total <= 0
          ? t(`${subject}: nothing spent yet — ${p} had ${money(prev.total)}`, `${subject} chưa chi — ${p} đã chi ${money(prev.total)}`)
          : prev.total <= 0
            ? t(`${subject}: ${money(cur.total)} — ${p} had nothing`, `${subject} chi ${money(cur.total)} — ${p} không chi khoản nào`)
            : pct === 0
              ? t(`${subject}: ${money(cur.total)}, level with ${p}`, `${subject} chi ${money(cur.total)}, ngang ${p}`)
              : t(
                  `${subject}: ${money(cur.total)}, ${Math.abs(pct ?? 0)}% ${(pct ?? 0) < 0 ? "less" : "more"} than ${p}`,
                  `${subject} chi ${money(cur.total)}, ${(pct ?? 0) < 0 ? "ít" : "nhiều"} hơn ${p} ${Math.abs(pct ?? 0)}%`
                );
  }

  // --- Theo nhóm: hợp hai kỳ, xếp theo số lớn hơn của hai kỳ ------------------
  const rows: RankRow[] = [];
  if (ready) {
    const map = new Map<string, { cur: number; prev: number }>();
    for (const g of ready.cur.groups) map.set(g.name, { cur: g.amount, prev: 0 });
    for (const g of ready.prev.groups) map.set(g.name, { cur: map.get(g.name)?.cur ?? 0, prev: g.amount });
    const all = [...map.entries()].sort((a, b) => Math.max(b[1].cur, b[1].prev) - Math.max(a[1].cur, a[1].prev));
    const head = all.length > MAX_ROWS ? all.slice(0, MAX_ROWS - 1) : all;
    const tail = all.slice(head.length);
    const items = head.map(([g, v]) => ({ key: g || "__none", name: g ? label(g) : t("No group", "Chưa có nhóm"), ...v }));
    if (tail.length)
      items.push({
        key: "__other",
        name: `${t("Other", "Khác")} (${tail.length})`,
        cur: tail.reduce((s, [, v]) => s + v.cur, 0),
        prev: tail.reduce((s, [, v]) => s + v.prev, 0),
      });
    const swing = items.reduce((best, r, i) => (Math.abs(r.cur - r.prev) > Math.abs(items[best].cur - items[best].prev) ? i : best), 0);
    const pLabel = span(ready.prev);
    items.forEach((r, i) =>
      rows.push({
        key: r.key,
        name: r.name,
        amount: r.cur,
        mark: r.prev,
        strong: i === swing,
        color: i === swing ? VIZ.accent : r.key === "__other" ? VIZ.other : VIZ.muted,
        sub: (
          <span className="tabular-nums">
            {pLabel}: {r.prev > 0 ? money(r.prev) : t("none", "không có")}
          </span>
        ),
      })
    );
  }

  return (
    <ChartCard
      title={headline}
      subtitle={
        ready
          ? t(
              `Spending ${span(ready.cur)} against ${prevName} (${span(ready.prev)}), by group`,
              `Chi ${span(ready.cur)} so với ${prevName} (${span(ready.prev)}), theo nhóm`
            )
          : t("Spending against the same period last month", "Chi tiêu so với cùng kỳ tháng trước")
      }
    >
      {failed && <p className="text-sm text-[var(--color-error)]">{t("Could not load", "Không tải được")}</p>}
      {!failed && !ready && <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>}
      {ready && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[var(--fill)] px-4 py-3 min-w-0">
              <div className="text-xs text-[var(--color-text-muted)]">{subject} · {span(ready.cur)}</div>
              <div className="text-lg font-bold tabular-nums text-[var(--color-text)] truncate">{formatVND(ready.cur.total)}</div>
              {ready.prev.total > 0 && ready.cur.total > 0 && <Delta pct={pct} upIsGood={false} />}
            </div>
            <div className="rounded-2xl bg-[var(--fill)] px-4 py-3 min-w-0">
              <div className="text-xs text-[var(--color-text-muted)]">{t("Last month", "Tháng trước")} · {span(ready.prev)}</div>
              <div className="text-lg font-bold tabular-nums text-[var(--color-text)] truncate">{formatVND(ready.prev.total)}</div>
              <div className="text-xs text-[var(--color-text-faint)]">
                {t(`${ready.prev.count} records`, `${ready.prev.count} khoản`)}
              </div>
            </div>
          </div>
          {rows.length > 0 && (
            <>
              <SeriesKey
                items={[
                  { label: subject, color: VIZ.muted, shape: "bar" },
                  { label: t("Same period last month", "Cùng kỳ tháng trước"), color: VIZ.ink, shape: "tick" },
                ]}
              />
              <RankList rows={rows} format={money} />
            </>
          )}
        </div>
      )}
    </ChartCard>
  );
}

/** Cùng phép so, rút còn MỘT dòng — cho thẻ Ngày và Tuần ở chế độ Gọn. */
export function SamePeriodLine({ from, to, refreshKey = 0 }: { from: string; to: string; refreshKey?: number }) {
  const { t, language } = useLanguage();
  const { ready, failed } = useSamePeriod(from, to, refreshKey);
  const money = (n: number) => compactMoney(n, language === "vi");
  const cls = "text-xs tabular-nums text-[var(--color-text-muted)]";
  if (failed) return <p className={cls}>{t("Could not load last month to compare", "Chưa đọc được tháng trước để so")}</p>;
  if (!ready) return <p className={cls}>{t("Comparing with last month…", "Đang so với tháng trước…")}</p>;
  const { cur, prev } = ready;
  const p = span(prev);
  if (prev.total <= 0)
    return <p className={cls}>{t(`Same period last month (${p}): nothing spent`, `Cùng kỳ tháng trước (${p}) không chi khoản nào`)}</p>;
  return (
    <p className={cls}>
      <Delta pct={pctChange(cur.total, prev.total)} upIsGood={false} />{" "}
      {t(`vs ${money(prev.total)} in the same period last month (${p})`, `so với ${money(prev.total)} cùng kỳ tháng trước (${p})`)}
    </p>
  );
}
