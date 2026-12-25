"use client";

import { useMemo } from "react";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import { acrossYears, chartMonths, type LedgerRow, type Side } from "@/lib/explore";
import Columns from "./Columns";
import { NumberTable } from "./MonthBars";
import { capital, type Words } from "./words";

const peakAt = (v: number[]) => v.reduce((b, x, i) => (x > 0 && (b < 0 || x > v[b]) ? i : b), -1);

/** Những câu cần NHIỀU NĂM hoặc nhiều tháng chồng lên nhau, ngoài tầm bảng Phân tích. */
export default function AcrossYears({ side, rows, month, today, words: w }: { side: Side; rows: LedgerRow[]; month: string; today: string; words: Words }) {
  const { t, money } = w;
  const inc = side === "in";
  const flow = inc ? ("in" as const) : ("out" as const);
  const { years, season } = useMemo(() => acrossYears(rows, side, today), [rows, side, today]);
  const thisYear = today.slice(0, 4);

  const yi = peakAt(years.map((y) => y.amount));

  const si = peakAt(season.map((s) => s.avg));
  const known = season.filter((s) => s.years > 0);
  const mean = known.length ? known.reduce((a, s) => a + s.avg, 0) / known.length : 0;
  const ratio = si >= 0 && mean > 0 ? season[si].avg / mean : 0;
  const span = Math.max(0, ...season.map((s) => s.years));
  const mName = (n: number) => w.month(`0000-${String(n).padStart(2, "0")}`);

  const days = useMemo(() => {
    const ms = new Set(chartMonths(month, today));
    const v = new Array<number>(31).fill(0);
    if (!inc) for (const r of rows) if ((r.kind === "expense" || r.kind === "refund") && ms.has(r.date.slice(0, 7))) v[Number(r.date.slice(8)) - 1] += r.amount;
    return v;
  }, [rows, month, today, inc]);
  const di = peakAt(days);
  const dayTotal = days.reduce((a, v) => a + Math.max(0, v), 0);

  return (
    <div className="fx-two">
      <GlassCard className="fx">
        <CardHead
          title={<span className="fx-h3">{yi < 0 ? t("By year", "Theo năm") : inc ? t(`${years[yi].year} is the best year, ${money(years[yi].amount)}`, `${years[yi].year} là năm thu nhiều nhất, ${money(years[yi].amount)}`) : t(`${years[yi].year} is the most expensive year, ${money(years[yi].amount)}`, `${years[yi].year} là năm chi nhiều nhất, ${money(years[yi].amount)}`)}</span>}
          subtitle={t(`Total per year. ${thisYear} is still running.`, `Tổng mỗi năm. Năm ${thisYear} chưa trọn.`)}
        />
        <Columns
          words={w} flow={flow} peak={yi} label={years.map((y) => `${y.year} ${money(y.amount)}`).join(", ")}
          rows={years.map((y) => ({ key: y.year, name: y.year, x: y.year, value: y.amount, open: y.year === thisYear }))}
        />
      </GlassCard>
      <GlassCard className="fx">
        <CardHead
          title={<span className="fx-h3">{ratio >= 1.3
            ? inc
              ? t(`${mName(si + 1)} usually pays best, ${ratio.toFixed(1)}× an average month`, `${capital(mName(si + 1))} thường thu cao nhất, gấp ${ratio.toFixed(1).replace(".", ",")} lần tháng trung bình`)
              : t(`${mName(si + 1)} usually costs most, ${ratio.toFixed(1)}× an average month`, `${capital(mName(si + 1))} thường chi nhiều nhất, gấp ${ratio.toFixed(1).replace(".", ",")} lần tháng trung bình`)
            : t("Fairly even across the year", "Khá đều giữa các tháng trong năm")}</span>}
          subtitle={span >= 2
            ? t(`Average for each calendar month over up to ${span} years, finished months only.`, `Trung bình từng tháng dương lịch, gộp tối đa ${span} năm, chỉ tính tháng đã trọn.`)
            : t("Only one year of finished months so far, not yet a pattern.", "Mới có một năm dữ liệu, chưa thành quy luật.")}
        />
        <Columns
          words={w} flow={flow} peak={ratio >= 1.3 ? si : -1} label={season.map((s) => `${mName(s.month)} ${money(s.avg)}`).join(", ")}
          rows={season.map((s) => ({ key: String(s.month), name: capital(mName(s.month)), x: String(s.month), value: s.avg }))}
        />
        <NumberTable words={w} head={[t("Month", "Tháng"), t("Average", "Trung bình"), t("Years counted", "Số năm tính")]} rows={season.map((s) => [capital(mName(s.month)), s.years ? w.full(s.avg) : "–", s.years])} />
      </GlassCard>
      {!inc && (
        <div className="fx-wide">
          <GlassCard className="fx">
            <CardHead
              title={<span className="fx-h3">{di < 0 ? t("By day of the month", "Theo ngày trong tháng") : t(`Day ${di + 1} of the month costs most, ${Math.round((days[di] / Math.max(1, dayTotal)) * 100)}% of 12 months of spending`, `Ngày ${di + 1} hằng tháng tốn nhất, ${Math.round((days[di] / Math.max(1, dayTotal)) * 100)}% chi tiêu 12 tháng rơi vào ngày này`)}</span>}
              subtitle={t("Twelve months stacked by day. Bills on a fixed date stand out.", "Mười hai tháng cộng dồn theo ngày. Khoản rơi vào ngày cố định sẽ nhô lên.")}
            />
            <Columns
              words={w} flow={flow} peak={di} height={190} label={di >= 0 ? `${t("Day", "Ngày")} ${di + 1}: ${money(days[di])}` : ""}
              rows={days.map((v, i) => ({ key: String(i), name: `${t("Day", "Ngày")} ${i + 1}`, x: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : undefined, value: Math.max(0, v) }))}
            />
          </GlassCard>
        </div>
      )}
    </div>
  );
}
