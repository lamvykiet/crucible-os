"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import type { BarShapeProps } from "recharts";
import { AlertCircle } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { formatVND, compactMoney } from "@/lib/formatMoney";
import { todayLocalIso } from "@/lib/localDate";
import { VIZ, GRID, BAR, TOOLTIP, xAxis, yAxis, pctChange, refLabel, barLabelAt } from "@/lib/viz";
import ChartCard, { Delta, SeriesKey } from "@/components/charts/ChartCard";
import MetricCard from "@/components/charts/MetricCard";
import SamePeriodCard, { SamePeriodLine } from "./SamePeriodCard";

// Hôm nay, hôm qua, cả tuần.
//
// Sổ thường được ghi vào buổi tối, lúc không còn sức đọc một trang đầy biểu đồ
// cả tháng. Khối này trả lời đúng ba câu hỏi của lúc đó — hôm nay tiêu gì, hôm
// qua tiêu gì, tuần này đang đi về đâu — rồi mới tới phần dài hơn.
//
// Biểu đồ theo docs/bieu-do.md: tiêu đề là câu kết luận tính từ dữ liệu, cột
// xám, chỉ điểm mà tiêu đề nói tới (hôm nay, tuần này, thứ tốn nhất) mang màu
// nhấn, đường tham chiếu ghi nhãn tại chỗ thay cho chú giải.

interface Slice {
  date?: string;
  income: number;
  expense: number;
  debtPrincipal: number;
  cashOut: number;
  net: number;
  count: number;
  items?: { supplier: string; type: string; categoryGroup: string; subGroup: string; totalAmount: number }[];
}

interface DayPoint {
  date: string;
  weekday: number;
  expense: number;
  income: number;
  count: number;
  lastWeek: number;
  future: boolean;
  isToday: boolean;
}

interface WeekData {
  today: Slice;
  yesterday: Slice;
  week: Slice & {
    from: string;
    to: string;
    topGroups: { name: string; amount: number; count: number }[];
    elapsedDays: number;
    /** false = tuần đã xong. */
    running: boolean;
  };
  prevWeek: Slice;
  days: DayPoint[];
  weeks: { name: string; from: string; expense: number; income: number; count: number; current: boolean }[];
  weekdayAverage: { weekday: number; avg: number }[];
  blankDays: string[];
  hasData: boolean;
}

const WEEKDAYS: [string, string][] = [
  ["Mon", "T2"], ["Tue", "T3"], ["Wed", "T4"], ["Thu", "T5"],
  ["Fri", "T6"], ["Sat", "T7"], ["Sun", "CN"],
];

/** "2026-10-05" → "05/10" */
function shortDate(iso: string) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** "10-05" (MM-DD, nhãn tuần của API) → "05/10" */
function weekLabel(mmdd: string) {
  return `${mmdd.slice(3, 5)}/${mmdd.slice(0, 2)}`;
}

/**
 * Vạch mốc "tuần trước" vẽ chồng lên cột tuần này (kiểu bullet graph).
 * Cột này nằm trên một trục X ẩn thứ hai (`xAxisId="prev"`) nên recharts đặt
 * nó TRÙNG chỗ với cột tuần này thay vì xếp cạnh — hai thanh song song là thứ
 * docs/bieu-do.md §2 dặn đừng làm.
 */
function LastWeekTick(props: BarShapeProps) {
  const { x, y, width, value } = props;
  const v = Array.isArray(value) ? value[1] - value[0] : value;
  if (!v) return null;
  return <rect x={x - 3} y={y - 1} width={width + 6} height={2.5} rx={1} fill={VIZ.ink} />;
}

/** Dáng chung của trạng thái rỗng trong thẻ. */
const EMPTY = "py-6 text-center text-sm text-[var(--color-text-muted)]";

const BRIEF_CARD =
  "bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] min-w-0 px-[var(--card-pad)] pt-4 pb-5 flex flex-col gap-3";

interface PanelProps {
  refreshKey: number;
  /** Bỏ hai danh sách hôm nay/hôm qua. Tab Chi tiêu đã có mục "Chi tiết theo
   *  ngày" làm đúng việc đó, bày lại là hai bản sao lệch nhau chờ xảy ra. */
  compact?: boolean;
  /** Một ngày bất kỳ trong tuần muốn xem. Bỏ trống là tuần đang chạy. */
  week?: string;
  /** Chế độ Gọn của Tổng quan: MỘT thẻ (câu kết luận, dòng so cùng kỳ tháng
   *  trước, bảy cột ngày) cao bằng thẻ Ngày bên cạnh. */
  brief?: boolean;
  /** Chỉ dùng với `brief`: thanh ‹ tuần › ngay trong thẻ. */
  nav?: ReactNode;
}

export default function WeekPanel({ refreshKey, compact = false, week: weekOf, brief = false, nav }: PanelProps) {
  const { t, language } = useLanguage();
  const expenseCats = useCategories("Expense");
  const [data, setData] = useState<WeekData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;
    (async () => {
      try {
        const res = await fetch(`/api/finance/week?today=${todayLocalIso()}${weekOf ? `&week=${weekOf}` : ""}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (ignore) return;
        if (json.success) {
          setData(json.data);
          setFailed(false);
        } else {
          setFailed(true);
        }
      } catch (e) {
        if (!ignore && (e as Error).name !== "AbortError") setFailed(true);
      }
    })();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [refreshKey, weekOf]);

  // Ở chế độ Gọn, thanh ‹ › nằm trong thẻ: lúc tải hay lỗi vẫn phải giữ nó.
  const frame = (body: ReactNode) =>
    brief ? (
      <section className={BRIEF_CARD}>
        {nav}
        {body}
      </section>
    ) : (
      body
    );

  if (failed) {
    return frame(
      <p role="alert" className={`${EMPTY} text-[var(--color-error)]!`}>
        {t("Could not load the week.", "Không tải được dữ liệu tuần.")}
      </p>
    );
  }
  // Đang tải tuần khác thì đừng để số của tuần cũ đứng dưới tiêu đề tuần mới.
  if (!data || (weekOf && (weekOf < data.week.from || weekOf > data.week.to))) {
    return frame(<p className={EMPTY}>{t("Loading...", "Đang tải...")}</p>);
  }

  const { today, yesterday, week, days, weeks, weekdayAverage, blankDays } = data;

  const vi = language === "vi";
  const money = (n: number) => compactMoney(n, vi);
  const label = (g: string) => expenseCats.label(g) || g;
  const dayName = (i: number) => t(WEEKDAYS[i][0], WEEKDAYS[i][1]);

  const dayChart = days.map((d) => ({
    ...d,
    name: dayName(d.weekday),
  }));
  const weekdayChart = weekdayAverage.map((w) => ({
    name: dayName(w.weekday),
    avg: w.avg,
  }));

  // So CÙNG KỲ: tuần này tới hôm nay với đúng những thứ đó của tuần trước.
  // Bản trước so nửa tuần đang chạy với CẢ tuần trước, nên thứ Ba nào cũng báo
  // "ít hơn tuần trước 70%" — đúng về số học, sai về ý nghĩa.
  const elapsed = days.filter((d) => !d.future);
  const soFar = elapsed.reduce((s, d) => s + d.expense, 0);
  const lastSoFar = elapsed.reduce((s, d) => s + d.lastWeek, 0);
  const likePct = pctChange(soFar, lastSoFar);
  const avgPerElapsedDay =
    week.elapsedDays > 0 ? Math.round(week.cashOut / week.elapsedDays) : 0;
  const todayIdx = dayChart.findIndex((d) => d.isToday);

  // Tên tuần trong mọi câu bên dưới. Tuần đã xong thì không được gọi là "tuần
  // này", và "tới nay / cùng kỳ" cũng hết nghĩa vì cả hai tuần đều đủ bảy ngày.
  const running = week.running;
  const wName = running
    ? t("This week", "Tuần này")
    : t(`Week ${shortDate(week.from)}–${shortDate(week.to)}`, `Tuần ${shortDate(week.from)}–${shortDate(week.to)}`);
  const prevName = running ? t("last week by this day", "cùng kỳ tuần trước") : t("the week before", "tuần trước đó");

  // --- Câu kết luận cho từng biểu đồ ------------------------------------------
  const sevenDayHeadline =
    soFar === 0 && lastSoFar === 0
      ? t(`${wName}: nothing spent`, `${wName} chưa chi khoản nào`)
      : likePct === null
        ? t(`${wName}: ${money(soFar)} out — ${prevName} had nothing`, `${wName} chi ${money(soFar)} — ${prevName} không chi gì`)
        : likePct === 0
          ? t(`${wName}: ${money(soFar)} out — level with ${prevName}`, `${wName} chi ${money(soFar)} — ngang ${prevName}`)
          : t(
              `${wName}: ${money(soFar)} out — ${Math.abs(likePct)}% ${likePct < 0 ? "less" : "more"} than ${prevName}`,
              `${wName} chi ${money(soFar)} — ${likePct < 0 ? "ít" : "nhiều"} hơn ${prevName} ${Math.abs(likePct)}%`
            );

  const curWeekIdx = weeks.findIndex((w) => w.current);
  const curWeek = curWeekIdx >= 0 ? weeks[curWeekIdx] : null;
  const doneWeeks = weeks.filter((w) => !w.current);
  const weekAvg = doneWeeks.length
    ? Math.round(doneWeeks.reduce((s, w) => s + w.expense, 0) / doneWeeks.length)
    : 0;
  const weeksHeadline =
    weekAvg === 0 && (!curWeek || curWeek.expense === 0)
      ? t("No spending in these twelve weeks", "Mười hai tuần này chưa ghi khoản chi nào")
      : !curWeek || weekAvg === 0
        ? t("Twelve weeks back", "Mười hai tuần gần nhất")
        : curWeek.expense > weekAvg
          ? t(
              `${wName}: ${money(curWeek.expense)}, above a typical week (${money(weekAvg)})`,
              `${wName} chi ${money(curWeek.expense)}, vượt mức một tuần thường (${money(weekAvg)})`
            )
          : t(
              `${wName}: ${money(curWeek.expense)}, under a typical week (${money(weekAvg)})`,
              `${wName} chi ${money(curWeek.expense)}, dưới mức một tuần thường (${money(weekAvg)})`
            );

  const maxWeekdayIdx = weekdayChart.reduce((best, w, i, arr) => (w.avg > arr[best].avg ? i : best), 0);
  const maxWeekday = weekdayChart[maxWeekdayIdx];
  const weekdayMean = weekdayChart.length
    ? Math.round(weekdayChart.reduce((s, w) => s + w.avg, 0) / weekdayChart.length)
    : 0;
  const weekdayHeadline =
    !maxWeekday || maxWeekday.avg === 0
      ? t("Not enough finished weeks to compare weekdays yet", "Chưa đủ tuần trọn vẹn để so các thứ")
      : t(
          `${maxWeekday.name} costs most — ${money(maxWeekday.avg)} on average`,
          `${maxWeekday.name} tốn nhất — trung bình ${money(maxWeekday.avg)}`
        );

  // Ba thẻ đầu. "Hôm qua" đặt cạnh "Hôm nay" vì ghi sổ buổi tối thì hôm qua mới
  // là ngày gần nhất đã trọn vẹn — so với một ngày mới đi được nửa chừng thì
  // không nói lên điều gì.
  //
  // Con số lớn của cả ba là TIỀN RA (chi tiêu + trả gốc) — nhãn nói rõ điều đó,
  // trước đây thẻ chỉ ghi "Hôm nay" và người đọc phải đoán số ấy là gì.
  const cards: {
    key: string;
    title: string;
    slice: Slice;
    /** Góc phải hàng nhãn: phạm vi ngày. */
    aside?: string;
    note: string;
  }[] = [
    {
      key: "today",
      title: t("Cash out today", "Tiền ra hôm nay"),
      slice: today,
      aside: today.date ? shortDate(today.date) : undefined,
      note:
        today.count === 0
          ? t("nothing recorded yet", "chưa ghi khoản nào")
          : t(`${today.count} records`, `${today.count} khoản`),
    },
    {
      key: "yesterday",
      title: t("Cash out yesterday", "Tiền ra hôm qua"),
      slice: yesterday,
      aside: yesterday.date ? shortDate(yesterday.date) : undefined,
      note:
        yesterday.count === 0
          ? t("nothing recorded", "không có khoản nào")
          : t(`${yesterday.count} records`, `${yesterday.count} khoản`),
    },
    {
      key: "week",
      title: t("Cash out this week", "Tiền ra tuần này"),
      slice: week,
      aside: `${shortDate(week.from)} – ${shortDate(week.to)}`,
      note: t(`${week.count} records`, `${week.count} khoản`),
    },
  ];
  // Xem lại tuần cũ thì "hôm nay / hôm qua" không liên quan: chỉ giữ thẻ tuần,
  // cạnh nó là tuần liền trước và ngày tốn nhất.
  const topDay = days.reduce((best, d) => (d.expense > best.expense ? d : best), days[0]);
  const shownCards = running
    ? cards
    : [
        { ...cards[2], title: t("Cash out that week", "Tiền ra trong tuần") },
        {
          key: "prev",
          title: t("The week before", "Tuần trước đó"),
          slice: data.prevWeek,
          note: t(`${data.prevWeek.count} records`, `${data.prevWeek.count} khoản`),
        },
        {
          key: "top",
          title: t("Costliest day", "Ngày tốn nhất"),
          slice: { income: 0, expense: topDay.expense, debtPrincipal: 0, cashOut: topDay.expense, net: 0, count: topDay.count },
          aside: topDay.expense > 0 ? `${dayName(topDay.weekday)} ${shortDate(topDay.date)}` : undefined,
          note: t(`${topDay.count} records`, `${topDay.count} khoản`),
        },
      ];

  const sevenDayChart = (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dayChart} margin={{ top: 18, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="name" {...xAxis} />
          <XAxis xAxisId="prev" dataKey="name" hide />
          <YAxis {...yAxis(money)} />
          <Tooltip
            {...TOOLTIP}
            formatter={(v, n) => [formatVND(Number(v) || 0), n]}
            labelFormatter={(l, p) => {
              const row = p?.[0]?.payload as DayPoint | undefined;
              return row ? `${l} · ${shortDate(row.date)}` : String(l);
            }}
          />
          {/* Hôm nay mang màu nhấn: trong bảy cột giống hệt nhau thì không
              có gì chỉ ra đang đứng ở đâu. Ngày chưa tới không có cột,
              chỉ còn vạch tuần trước — thấy trước phía trước còn gì. */}
          <Bar
            dataKey="expense"
            name={wName}
            {...BAR}
            fill={VIZ.muted}
            label={todayIdx >= 0 ? barLabelAt(dayChart, "expense", todayIdx, money) : undefined}
          >
            {dayChart.map((d) => (
              <Cell key={d.date} fill={d.isToday ? VIZ.accent : VIZ.muted} />
            ))}
          </Bar>
          <Bar
            xAxisId="prev"
            dataKey="lastWeek"
            name={t("Last week", "Tuần trước")}
            maxBarSize={BAR.maxBarSize}
            fill={VIZ.ink}
            shape={LastWeekTick}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
  const blankNote = blankDays.length > 0 && (
    <p className="text-xs flex items-start gap-2 text-[var(--color-text-muted)]">
      <AlertCircle size={14} className="shrink-0 mt-0.5 text-[var(--color-warning)]" />
      <span>
        {t(
          `${blankDays.length} day(s) that week with nothing recorded: `,
          `${blankDays.length} ngày trong tuần chưa có khoản nào: `
        )}
        <b className="text-[var(--color-text)]">{blankDays.map(shortDate).join(", ")}</b>
      </span>
    </p>
  );
  const weekKeys = [
    { label: wName, color: VIZ.muted, shape: "bar" as const },
    ...(todayIdx >= 0 ? [{ label: t("Today", "Hôm nay"), color: VIZ.accent, shape: "bar" as const }] : []),
    { label: t("Last week", "Tuần trước"), color: VIZ.ink, shape: "tick" as const },
  ];
  const weekTo = running && today.date ? today.date : week.to;

  if (brief) {
    return frame(
      <>
        <div>
          <p className="c-serif">{sevenDayHeadline}</p>
          <div className="mt-1"><SamePeriodLine from={week.from} to={weekTo} refreshKey={refreshKey} /></div>
        </div>
        {sevenDayChart}
        <SeriesKey items={weekKeys} />
        {blankNote}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* --- Ba thẻ --- */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {shownCards.map((c) => (
          <MetricCard
            key={c.key}
            label={c.title}
            aside={c.aside}
            // Tiền ra là số MỨC: màu mực. Chênh lệch so tuần trước mới mang màu.
            value={<span className="whitespace-nowrap">{formatVND(c.slice.cashOut)}</span>}
            delta={
              c.key === "week" && lastSoFar > 0 ? (
                <Delta pct={likePct} upIsGood={false} vs={running ? t("vs same days last week", "so cùng kỳ tuần trước") : t("vs the week before", "so tuần trước đó")} />
              ) : undefined
            }
            note={
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                <span>{c.note}</span>
                {c.slice.income > 0 && (
                  <span className="whitespace-nowrap">
                    + {formatVND(c.slice.income)} {t("in", "thu vào")}
                  </span>
                )}
                {c.slice.debtPrincipal > 0 && (
                  <span className="whitespace-nowrap">
                    {t("incl. principal", "gồm trả gốc")} {money(c.slice.debtPrincipal)}
                  </span>
                )}
                {c.key === "week" && (
                  <span className="whitespace-nowrap">
                    {t("avg/day", "BQ/ngày")} <b className="text-[var(--color-text)]">{money(avgPerElapsedDay)}</b>
                  </span>
                )}
              </span>
            }
          />
        ))}
      </div>

      {/* --- Bảy ngày, đặt cạnh tuần trước --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <ChartCard
          title={sevenDayHeadline}
          subtitle={t(
            "Cash out per day, against the same weekday one week earlier",
            "Tiền ra mỗi ngày, so với đúng thứ đó một tuần trước"
          )}
          keys={weekKeys}
        >
          {sevenDayChart}
          {blankNote}
        </ChartCard>

        {/* --- Tuần này tiêu vào nhóm nào, so với CÙNG KỲ THÁNG TRƯỚC (chủ dự án 07/12):
            thứ Hai → hôm nay đặt cạnh đúng những ngày đó lùi một tháng. --- */}
        {today.date && <SamePeriodCard kind="week" from={week.from} to={weekTo} refreshKey={refreshKey} />}
      </div>

      {/* --- Hai danh sách: hôm nay và hôm qua --- */}
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 items-start ${compact ? "hidden" : ""}`}>
        {[today, yesterday].map((slice, i) => (
          <ChartCard
            key={slice.date}
            title={i === 0 ? t("Today in detail", "Hôm nay có gì") : t("Yesterday in detail", "Hôm qua có gì")}
            action={
              <span className="flex-none text-xs tabular-nums text-[var(--color-text-faint)]">
                {slice.date ? shortDate(slice.date) : ""}
              </span>
            }
          >
            {!slice.items || slice.items.length === 0 ? (
              <p className={EMPTY}>{t("Nothing recorded.", "Không có khoản nào.")}</p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {slice.items.map((it, j) => (
                  <li key={`${it.supplier}-${j}`} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-bold text-sm text-[var(--color-text)]">
                        {it.supplier || t("(no name)", "(chưa đặt tên)")}
                      </span>
                      <span
                        className={`flex-none tabular-nums whitespace-nowrap font-bold text-sm ${
                          it.type?.toLowerCase() === "income"
                            ? "text-[var(--color-success)]"
                            : "text-[var(--color-text)]"
                        }`}
                      >
                        {it.type?.toLowerCase() === "income" ? "+" : ""}
                        {formatVND(it.totalAmount)}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--color-text-faint)] mt-0.5 truncate">
                      {label(it.categoryGroup)}
                      {it.subGroup ? ` · ${it.subGroup}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
        ))}
      </div>

      {/* --- Bối cảnh dài hơn: 12 tuần và trung bình theo thứ --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <ChartCard
          title={weeksHeadline}
          subtitle={t(
            "Cash out per week, labelled by its Monday · dashed line = average of the 11 earlier weeks",
            "Tiền ra mỗi tuần, nhãn là thứ Hai của tuần · nét đứt = trung bình 11 tuần trước đó"
          )}
        >
          {/* Không trục Y, không lưới: cột tuần này ghi số, đường trung bình
              ghi số — hai mốc đó đủ để đọc mọi cột còn lại. */}
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  {...xAxis}
                  tickFormatter={(v) => weekLabel(String(v))}
                  interval="preserveStartEnd"
                  minTickGap={6}
                />
                <Tooltip
                  {...TOOLTIP}
                  formatter={(v) => [formatVND(Number(v) || 0), t("Cash out", "Tiền ra")]}
                  labelFormatter={(l) => t(`Week of ${weekLabel(String(l))}`, `Tuần từ ${weekLabel(String(l))}`)}
                />
                {weekAvg > 0 && (
                  <ReferenceLine
                    y={weekAvg}
                    stroke={VIZ.muted}
                    strokeDasharray="4 3"
                    label={refLabel(`${t("avg", "TB")} ${money(weekAvg)}`)}
                  />
                )}
                <Bar
                  dataKey="expense"
                  name={t("Cash out", "Tiền ra")}
                  {...BAR}
                  fill={VIZ.muted}
                  label={curWeekIdx >= 0 ? barLabelAt(weeks, "expense", curWeekIdx, money) : undefined}
                >
                  {weeks.map((w) => (
                    <Cell key={w.from} fill={w.current ? VIZ.accent : VIZ.muted} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={weekdayHeadline}
          subtitle={t(
            "Average cash out per weekday over the 11 weeks before the one shown",
            "Tiền ra trung bình mỗi thứ, 11 tuần liền trước tuần đang xem"
          )}
        >
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdayChart} margin={{ top: 18, right: 4, left: 4, bottom: 0 }}>
                <XAxis dataKey="name" {...xAxis} />
                <Tooltip {...TOOLTIP} formatter={(v) => [formatVND(Number(v) || 0), t("Average", "Trung bình")]} />
                {weekdayMean > 0 && (
                  <ReferenceLine
                    y={weekdayMean}
                    stroke={VIZ.muted}
                    strokeDasharray="4 3"
                    label={refLabel(`${t("avg/day", "TB/ngày")} ${money(weekdayMean)}`)}
                  />
                )}
                <Bar
                  dataKey="avg"
                  name={t("Average", "Trung bình")}
                  {...BAR}
                  fill={VIZ.muted}
                  label={maxWeekday && maxWeekday.avg > 0 ? barLabelAt(weekdayChart, "avg", maxWeekdayIdx, money) : undefined}
                >
                  {weekdayChart.map((w, i) => (
                    <Cell key={w.name} fill={i === maxWeekdayIdx && w.avg > 0 ? VIZ.accent : VIZ.muted} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
