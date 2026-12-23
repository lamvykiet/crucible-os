"use client";

import { LayoutGrid, Calendar, Receipt, ChevronDown, AlertCircle, ListChecks } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import { useState, useEffect, useRef } from "react";
import { CalendarDays, CalendarRange, CalendarCheck } from "lucide-react";
import TransactionModal from "./TransactionModal";
import ScanInvoiceModal from "./ScanInvoiceModal";
import PendingReviewButton from "./PendingReviewButton";
import DayTransactionsCard from "./DayTransactionsCard";
import LoadFailed from "./LoadFailed";
import TodayAndWeek from "./TodayAndWeek";
import IncompleteDataModal from "./IncompleteDataModal";
import PeriodComparison from "./PeriodComparison";
import ExpenseGroupAnalysis from "./ExpenseGroupAnalysis";
import StackedMonthTooltip from "./StackedMonthTooltip";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { compactMoney } from "@/lib/formatMoney";
import { formatVND } from "@/lib/formatMoney";
import { VIZ, GRID, yAxis, BAR, STACK_GAP, TOOLTIP, pctChange, catColor, drawnIndex, stackTotalAt } from "@/lib/viz";
import ChartCard, { StatTile } from "@/components/charts/ChartCard";
import SectionHeader from "@/components/charts/SectionHeader";
import { RankList, type RankRow } from "@/components/charts/RankBar";
import { monthAxis } from "./MonthAxisTick";
import { en } from "@/lib/plural";
import PageIntro from "@/components/PageIntro";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import SegRing from "@/components/charts/SegRing";
import PillBars from "@/components/charts/PillBars";
import { pillSeries } from "@/components/charts/pillSeries";
import { moneyBig } from "@/components/SceneSummary";
import { groupIcon, rankGroups } from "@/lib/groupViz";

// Biểu đồ trong tab này theo docs/bieu-do.md: tiêu đề là câu kết luận tính từ
// dữ liệu, cột xám, chỉ điểm mà câu đó nói tới mang màu nhấn, ghi số ở MỘT chỗ.

const OTHER_KEY = "__other";
/** Số nhóm hiện riêng trong thẻ "theo nhóm"; phần đuôi gộp thành "Khác". */
const RANK_SHOW = 6;

interface CategorySlice { name: string; amount: number }
interface SeriesPoint { name: string; amount: number }
/** Điểm có kèm SỐ giao dịch, không chỉ số tiền. */
interface CountedPoint { name: string; amount: number; count: number }
interface TransactionInfo {
  id: string;
  date: string;
  supplier: string;
  amount: number;
  category: string;
  subGroup: string;
  paymentMethod: string;
  itemCount: number;
  missing: { subGroup: boolean; paymentMethod: boolean; items: boolean };
}

interface ExpenseData {
  totals: {
    day: number;
    month: number;
    year: number;
  };
  categoryBreakdowns: {
    day: CategorySlice[];
    month: CategorySlice[];
    year: CategorySlice[];
  };
  avgDailyExpense: number;
  eomForecast: number;
  categoriesCount: number;
  dailySeries: CountedPoint[];
  /** Ngày trong tháng (01–31), gộp 12 tháng gần nhất. */
  dayOfMonth: CountedPoint[];
  /** Tổng chi theo năm, mọi năm đã có dữ liệu. */
  yearlySeries: CountedPoint[];
  monthlySeries: SeriesPoint[];
  /** Mỗi dòng: { name, total, "<tên nhóm>": số tiền... } cho 12 tháng. */
  monthlyBreakdown: Record<string, string | number>[];
  /** Các nhóm được vẽ, đúng thứ tự; "__other" là phần đuôi đã gộp. */
  monthlyCategoryKeys: string[];
  topMerchants: CategorySlice[];
  recentTransactions: TransactionInfo[];
  hasData: boolean;
}

const EMPTY: ExpenseData = {
  totals: { day: 0, month: 0, year: 0 },
  categoryBreakdowns: { day: [], month: [], year: [] },
  avgDailyExpense: 0, eomForecast: 0, categoriesCount: 0,
  dailySeries: [], dayOfMonth: [], yearlySeries: [],
  monthlySeries: [], monthlyBreakdown: [], monthlyCategoryKeys: [],
  topMerchants: [], recentTransactions: [], hasData: false,
};

/** Vị trí giá trị lớn nhất; -1 khi mảng rỗng hoặc không có giá trị dương. */
function argmax(values: number[]) {
  let at = -1;
  let best = 0;
  values.forEach((v, i) => {
    if (v > best) {
      best = v;
      at = i;
    }
  });
  return at;
}

/** Trục ngày 01–31: chỉ ghi ngày 1, 5, 10, 15… — 31 nhãn không vừa khổ 375px. */
const dayTick = (d: string | number) => {
  const n = Number(d);
  return n === 1 || n % 5 === 0 ? String(n) : "";
};

/** "2026-10" → "T10" / "Oct" */
const monthShort = (k: string, vi: boolean) => {
  const m = Number(k.slice(5, 7));
  if (!m) return k;
  return vi ? `T${m}` : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
};

export default function ExpenseTab() {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const money = (n: number) => compactMoney(n, vi);
  const { label } = useCategories("Expense");
  const [selectedMonth, setSelectedMonth] = useState(() => thisMonthLocalIso());
  const [timeRange, setTimeRange] = useState<"day" | "month" | "year">("month");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [scannedData, setScannedData] = useState<any>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Ngày đang mở chi tiết, chọn bằng cách bấm vào một điểm trên biểu đồ ngày.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [isIncompleteOpen, setIsIncompleteOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<ExpenseData>(EMPTY);
  const [failed, setFailed] = useState(false);

  // Lưu xong thì tải lại ngầm, không gỡ khối Ngày/Tuần: xem DashboardTab.
  const shownMonth = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      if (shownMonth.current !== selectedMonth) setIsLoading(true);
      try {
        const monthParam = selectedMonth || thisMonthLocalIso();
        const res = await fetch(`/api/finance/expense?month=${monthParam}&today=${todayLocalIso()}`, { signal: controller.signal });
        const result = await res.json().catch(() => null);
        if (res.ok && result?.success) {
          setData({ ...EMPTY, ...result.data });
          setFailed(false);
          shownMonth.current = selectedMonth;
        } else {
          setData(EMPTY);
          setFailed(true);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setData(EMPTY);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [selectedMonth, refreshKey]);

  const {
    totals, categoryBreakdowns, avgDailyExpense, eomForecast, categoriesCount,
    monthlyBreakdown, monthlyCategoryKeys,
    dailySeries, dayOfMonth, yearlySeries,
    topMerchants, recentTransactions,
  } = data;

  const currentTotal = totals[timeRange] || 0;
  const currentCategoryBreakdown = categoryBreakdowns[timeRange] || [];
  const mm = monthShort(selectedMonth, vi);
  const year = selectedMonth.slice(0, 4);
  const isThisMonth = selectedMonth === thisMonthLocalIso();
  // Ngày của khối "Hôm nay" đầu trang: hôm nay nếu đang xem tháng này, tháng cũ thì
  // ngày cuối cùng có chi (giống Tổng quan) — mở tháng 6 mà hiện "hôm nay" là vô nghĩa.
  const lastSpendDay = [...dailySeries].reverse().find((d) => d.amount > 0)?.name ?? null;
  const focusDate = isThisMonth ? todayLocalIso() : lastSpendDay ? `${selectedMonth}-${lastSpendDay}` : null;
  /** Ghi thêm một khoản vào đúng ngày đang xem. */
  const addOn = (date: string) => {
    setScannedData({ date });
    setIsModalOpen(true);
  };
  const groupName = (k: string) => (k === OTHER_KEY ? t("Other", "Khác") : label(k));

  // --- Bốn con số -----------------------------------------------------------
  const paceHeadline =
    totals.month <= 0
      ? t(`No spending recorded in ${mm} ${year}`, `Tháng ${Number(selectedMonth.slice(5, 7))}/${year} chưa ghi khoản chi nào`)
      : isThisMonth
        ? t(
            `${money(totals.month)} spent in ${mm} so far — on pace for ${money(eomForecast)}`,
            `${mm} đã chi ${money(totals.month)} — đà này cuối tháng khoảng ${money(eomForecast)}`
          )
        : t(`${money(totals.month)} spent in ${mm} ${year}`, `${mm}/${year} chi ${money(totals.month)}`);

  // --- Theo nhóm (thay cho bánh donut) -------------------------------------
  const sliceSum = currentCategoryBreakdown.reduce((s, c) => s + c.amount, 0);
  const shareOf = (v: number) => (sliceSum > 0 ? Math.round((v / sliceSum) * 100) : 0);
  const rangeText =
    timeRange === "day"
      ? t("the day's spending", "chi trong ngày")
      : timeRange === "year"
        ? t(`${year} spending`, `chi năm ${year}`)
        : t(`${mm} spending`, `chi ${mm}`);
  const topSlice = currentCategoryBreakdown[0];
  const categoryHeadline = topSlice
    ? t(
        `${label(topSlice.name)} takes ${shareOf(topSlice.amount)}% of ${rangeText}`,
        `${label(topSlice.name)} chiếm ${shareOf(topSlice.amount)}% ${rangeText}`
      )
    : t("Nothing spent in this range", "Khoảng này chưa chi gì");
  const ringRanked = rankGroups(currentCategoryBreakdown.map((c) => ({ name: c.name, value: c.amount })), 5);
  const ringSum = ringRanked.reduce((x, g) => x + g.value, 0);
  const ringBig = moneyBig(ringSum, vi);
  const ringUnit = ringBig ? (ringBig.unit === "tr" || ringBig.unit === "m" ? `${ringBig.unit} ₫` : ringBig.unit) : undefined;
  const shownSlices = currentCategoryBreakdown.slice(0, RANK_SHOW);
  const restSlices = currentCategoryBreakdown.slice(RANK_SHOW);
  const categoryRows: RankRow[] = shownSlices.map((c, i) => ({
    key: c.name,
    name: label(c.name),
    amount: c.amount,
    color: i === 0 ? VIZ.accent : VIZ.muted,
    strong: i === 0,
    note: `${shareOf(c.amount)}%`,
  }));
  if (restSlices.length > 0) {
    const rest = restSlices.reduce((s, c) => s + c.amount, 0);
    categoryRows.push({
      key: OTHER_KEY,
      name: t(`Other (${restSlices.length})`, `Khác (${restSlices.length} nhóm)`),
      amount: rest,
      color: VIZ.other,
      note: `${shareOf(rest)}%`,
    });
  }

  // --- Từng ngày trong tháng -------------------------------------------------
  const peakDay = argmax(dailySeries.map((d) => d.amount));
  const dailyHeadline =
    peakDay < 0
      ? t(`No spending recorded in ${mm} yet`, `Tháng ${Number(selectedMonth.slice(5, 7))} chưa ghi khoản chi nào`)
      : t(
          `The ${Number(dailySeries[peakDay].name)}${ordinal(Number(dailySeries[peakDay].name))} was the biggest day — ${money(dailySeries[peakDay].amount)}, against ${money(avgDailyExpense)} on an average day`,
          `Ngày ${Number(dailySeries[peakDay].name)} chi nhiều nhất — ${money(dailySeries[peakDay].amount)}, trong khi trung bình ${money(avgDailyExpense)} một ngày`
        );

  const peakCount = argmax(dailySeries.map((d) => d.count));
  const txCount = dailySeries.reduce((s, d) => s + d.count, 0);
  const activeDays = dailySeries.filter((d) => d.count > 0).length;
  // Câu đầu trang: ít giao dịch thì nói thẳng là chưa đủ để dự báo.
  const paceLede =
    isThisMonth && totals.month > 0 && txCount < 5
      ? t(
          `${money(totals.month)} spent in ${mm} so far, from ${en(txCount, "entry", "entries")} — too few to forecast the month.`,
          `${mm} mới ghi ${txCount} khoản, tổng ${money(totals.month)} — chưa đủ để dự báo cả tháng.`
        )
      : paceHeadline + ".";
  const countHeadline =
    peakCount < 0
      ? t(`No transactions in ${mm} yet`, `${mm} chưa có giao dịch nào`)
      : t(
          `${en(txCount, "transaction")} over ${en(activeDays, "day")} — the busiest was the ${Number(dailySeries[peakCount].name)}${ordinal(Number(dailySeries[peakCount].name))} with ${dailySeries[peakCount].count}`,
          `${txCount} giao dịch trong ${activeDays} ngày — đông nhất là ngày ${Number(dailySeries[peakCount].name)} với ${dailySeries[peakCount].count} khoản`
        );

  const peakDom = argmax(dayOfMonth.map((d) => d.amount));
  const domSum = dayOfMonth.reduce((s, d) => s + Math.max(0, d.amount), 0);
  const domHeadline =
    peakDom < 0
      ? t("No spending in the last 12 months", "12 tháng qua chưa có khoản chi nào")
      : t(
          `The ${Number(dayOfMonth[peakDom].name)}${ordinal(Number(dayOfMonth[peakDom].name))} of the month costs the most — ${Math.round((dayOfMonth[peakDom].amount / Math.max(1, domSum)) * 100)}% of a year's spending lands on it`,
          `Ngày ${Number(dayOfMonth[peakDom].name)} hằng tháng tốn nhất — ${Math.round((dayOfMonth[peakDom].amount / Math.max(1, domSum)) * 100)}% chi tiêu cả năm rơi vào ngày này`
        );

  // --- 12 tháng theo nhóm ----------------------------------------------------
  const curMonthIdx = monthlyBreakdown.length - 1;
  const groupTotals = monthlyCategoryKeys.map((k) =>
    monthlyBreakdown.reduce((s, row) => s + (Number(row[k]) || 0), 0)
  );
  const allGroups = groupTotals.reduce((s, v) => s + v, 0);
  const leadKey = monthlyCategoryKeys.find((k) => k !== OTHER_KEY);
  const leadShare =
    leadKey && allGroups > 0 ? Math.round((groupTotals[monthlyCategoryKeys.indexOf(leadKey)] / allGroups) * 100) : 0;
  const monthlyHeadline = leadKey
    ? t(
        `${groupName(leadKey)} is the biggest slice of the last 12 months — ${leadShare}% of spending`,
        `${groupName(leadKey)} là phần lớn nhất 12 tháng qua — ${leadShare}% tổng chi`
      )
    : t("No expenses in the last 12 months", "12 tháng qua chưa có khoản chi nào");
  const curRow = monthlyBreakdown[curMonthIdx];
  const curMonthTotal = curRow ? Number(curRow.total) || 0 : 0;
  // Khúc trên cùng CÓ GIÁ TRỊ của cột tháng đang xem — nhãn tổng gắn vào đó.
  const topKeyAtCur = curRow
    ? [...monthlyCategoryKeys].reverse().find((k) => (Number(curRow[k]) || 0) > 0)
    : undefined;
  const lastKey = monthlyCategoryKeys[monthlyCategoryKeys.length - 1];

  // --- Theo năm ----------------------------------------------------------------
  const lastYearIdx = yearlySeries.length - 1;
  const ly = yearlySeries[lastYearIdx];
  const prevY = yearlySeries[lastYearIdx - 1];
  const running = ly && ly.name === String(new Date().getFullYear());
  const yearlyHeadline = !ly
    ? t("No spending recorded yet", "Chưa ghi khoản chi nào")
    : prevY && prevY.amount > 0
      ? running
        ? t(
            `${ly.name} so far: ${money(ly.amount)} — ${Math.round((ly.amount / prevY.amount) * 100)}% of all of ${prevY.name}`,
            `${ly.name} tới nay: ${money(ly.amount)} — bằng ${Math.round((ly.amount / prevY.amount) * 100)}% cả năm ${prevY.name}`
          )
        : t(
            `${ly.name} spending: ${money(ly.amount)}, ${signedPct(pctChange(ly.amount, prevY.amount))} on ${prevY.name}`,
            `Năm ${ly.name} chi ${money(ly.amount)}, ${signedPct(pctChange(ly.amount, prevY.amount))} so ${prevY.name}`
          )
      : t(`${ly.name}: ${money(ly.amount)} spent`, `Năm ${ly.name} chi ${money(ly.amount)}`);

  // --- Dữ liệu cột viên (PillBars) -------------------------------------------
  const dailyPills = pillSeries(dailySeries, (d) => d.amount, money, { accent: peakDay, xLabel: (d) => dayTick(d.name) });
  const countPills = pillSeries(dailySeries, (d) => d.count, (v) => String(v), { accent: peakCount, xLabel: (d) => dayTick(d.name) });
  const domPills = pillSeries(dayOfMonth, (d) => d.amount, money, { accent: peakDom, xLabel: (d) => dayTick(d.name) });
  const yearPills = pillSeries(yearlySeries, (d) => d.amount, money, { accent: lastYearIdx, labelAll: true, partialLast: !!running });

  // --- Nơi chi -------------------------------------------------------------------
  const merchantTop = topMerchants[0];
  const merchantHeadline = merchantTop
    ? totals.month > 0
      ? t(
          `${merchantTop.name} is where the most went in ${mm} — ${Math.round((merchantTop.amount / totals.month) * 100)}% of spending`,
          `${merchantTop.name} là nơi chi nhiều nhất ${mm} — ${Math.round((merchantTop.amount / totals.month) * 100)}% tổng chi`
        )
      : t(`${merchantTop.name} is where the most went in ${mm}`, `${merchantTop.name} là nơi chi nhiều nhất ${mm}`)
    : t("Top merchants", "Nơi chi nhiều nhất");
  const merchantRows: RankRow[] = topMerchants.map((m, i) => ({
    key: m.name,
    name: m.name,
    amount: m.amount,
    color: i === 0 ? VIZ.accent : VIZ.muted,
    strong: i === 0,
  }));

  function ordinal(n: number) {
    if (vi) return "";
    const s = n % 100;
    if (s >= 11 && s <= 13) return "th";
    return ["th", "st", "nd", "rd"][n % 10] ?? "th";
  }
  function signedPct(p: number | null) {
    if (p === null) return t("new", "mới");
    return `${p > 0 ? "+" : ""}${p}%`;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <PageIntro
        title={t("Expense", "Chi tiêu")}
        kicker={`${mm} ${year}`}
        lede={paceLede}
        aside={
          <>
            <CustomMonthPicker value={selectedMonth} onChange={setSelectedMonth} />
            <PendingReviewButton refreshKey={refreshKey} onProcessed={() => setRefreshKey(k => k + 1)} />
          </>
        }
      />
      {/* Nút Quét hoá đơn / Thêm chi phí đã bỏ khỏi khe hành động (chủ dự án 17/11/2026): dock đáy lo. */}

      {/* Hai khối ĐẦU TIÊN (chủ dự án 06–07/12): ngày + tuần, cả hai so cùng kỳ tháng trước. */}
      {!isLoading && (
        <TodayAndWeek date={focusDate} isCurrent={isThisMonth} refreshKey={refreshKey} onAdd={addOn} />
      )}

      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setScannedData(null);
        }}
        onSuccess={() => setRefreshKey(k => k + 1)}
        initialData={scannedData}
      />
      <ScanInvoiceModal
        isOpen={isScanModalOpen}
        onClose={() => setIsScanModalOpen(false)}
        onSuccess={() => {
          setIsScanModalOpen(false);
          setRefreshKey(k => k + 1);
        }}
      />
      <IncompleteDataModal
        isOpen={isIncompleteOpen}
        onClose={() => setIsIncompleteOpen(false)}
        onSaved={() => setRefreshKey(k => k + 1)}
      />

      {/* Main Cards Row */}
      {isLoading ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : failed ? (
        <LoadFailed what={t("spending", "chi tiêu")} onRetry={() => setRefreshKey((k) => k + 1)} />
      ) : (
        <>
          {/* Bốn con số: một ô chính (theo khoảng đang chọn), ba ô bối cảnh. */}
          <section className="bg-[var(--color-surface)] rounded-2xl p-5 md:p-6 border border-[var(--color-border)] flex flex-col gap-4 min-w-0">
            <header>
              <h4 className="c-h5 text-[var(--color-text)] text-balance">{t("Spending at a glance", "Chi tiêu trong một cái nhìn")}</h4>
              <p className="text-xs text-[var(--color-text-faint)] mt-1">
                {isThisMonth
                  ? t(
                      "forecast = average day so far × days in the month",
                      "dự báo = trung bình một ngày tới nay × số ngày trong tháng"
                    )
                  : t(`spending in ${mm}/${year}`, `chi tiêu ${mm}/${year}`)}
              </p>
            </header>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatTile
                emphasis
                label={
                  <span className="relative inline-flex items-center">
                    <select
                      value={timeRange}
                      onChange={(e) => setTimeRange(e.target.value as "day" | "month" | "year")}
                      aria-label={t("Range", "Khoảng thời gian")}
                      className="appearance-none bg-transparent text-base md:text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] focus:outline-none cursor-pointer pr-4"
                    >
                      <option value="day">{t("Daily Expense", "Chi tiêu ngày")}</option>
                      <option value="month">{t("Monthly Expense", "Chi tiêu tháng")}</option>
                      <option value="year">{t("Yearly Expense", "Chi tiêu năm")}</option>
                    </select>
                    <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)] pointer-events-none" />
                  </span>
                }
                value={formatVND(currentTotal)}
              />
              <StatTile label={t("Avg per day", "Trung bình/ngày")} value={formatVND(avgDailyExpense)} />
              <StatTile label={t("End of month forecast", "Dự báo cuối tháng")} value={formatVND(eomForecast)} />
              <StatTile label={t("Categories used", "Số nhóm đã chi")} value={categoriesCount} />
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Theo nhóm: cột ngang xếp hạng thay cho bánh donut — so độ dài
                thanh dễ hơn so góc lát bánh, và tên dài không phải chen vào
                chú giải dưới đáy. */}
            <GlassCard>
              <CardHead
                icon={LayoutGrid}
                tone="spend"
                title={categoryHeadline}
                subtitle={t(`Spending by category · ${rangeText}`, `Chi theo nhóm · ${rangeText}`)}
                wrap
              />
              {ringRanked.length === 0 ? (
                <p className="c-pace-cap" style={{ margin: "16px 0" }}>
                  {t("No spending in this range yet. Add an expense and the groups appear here.", "Khoảng này chưa có khoản chi nào. Ghi một khoản chi, các nhóm sẽ hiện ở đây.")}
                </p>
              ) : (
                <div className="c-split stack">
                  <SegRing
                    small
                    groups={ringRanked.map((g) => ({ key: g.key, name: g.name, value: g.value, color: g.color, icon: g.key === OTHER_KEY ? LayoutGrid : groupIcon(g.name) }))}
                    total={ringSum}
                    centerNum={ringBig?.value ?? "0"}
                    centerUnit={ringUnit}
                    caption={t("total spent", "tổng chi")}
                    ariaLabel={
                      t("Spending by category: ", "Chi theo nhóm: ") +
                      ringRanked.map((g) => `${groupName(g.key)} ${Math.round((g.value / ringSum) * 100)}%`).join(", ")
                    }
                  />
                  <div className="c-glist">
                    {ringRanked.map((g) => (
                      <div key={g.key} className="gr" style={{ ["--rg-c" as string]: `var(--rg-${g.color})` }}>
                        <i />
                        <span>{groupName(g.key)}</span>
                        <span className="a">{formatVND(g.value)}</span>
                        <span className="pc">{Math.round((g.value / ringSum) * 100)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </GlassCard>

            {/* Từng ngày: cột xám, ngày chi nhiều nhất màu nhấn + ghi số;
                đường trung bình ghi nhãn tại chỗ. Không trục Y, không lưới. */}
            <GlassCard className="md:col-span-2">
              <CardHead
                icon={CalendarDays}
                tone="spend"
                title={dailyHeadline}
                subtitle={t(`Spending per day, ${mm}/${year} · dashed line = daily average`, `Chi mỗi ngày, ${mm}/${year} · nét đứt = trung bình một ngày`)}
                wrap
              />
              {dailySeries.length === 0 ? (
                <p className="c-pace-cap" style={{ margin: "16px 0" }}>{t("No days to show yet.", "Chưa có ngày nào để hiện.")}</p>
              ) : (
                <PillBars
                  data={dailyPills.data}
                  max={dailyPills.max}
                  refLine={avgDailyExpense > 0 ? { value: avgDailyExpense, label: `${t("Avg", "TB")} ${money(avgDailyExpense)}` } : undefined}
                  height={300}
                  ariaLabel={t(`Spending per day in ${mm}/${year}`, `Chi mỗi ngày ${mm}/${year}`) + (peakDay >= 0 ? `: ${t("peak", "cao nhất")} ${t("day", "ngày")} ${Number(dailySeries[peakDay].name)} ${money(dailySeries[peakDay].amount)}` : "")}
                />
              )}
            </GlassCard>
          </div>

          {/* Bảng so sánh kỳ xuống dưới hai biểu đồ: hai biểu đồ là thứ nhìn
              trước, bảng số là thứ tra sau. */}
          <PeriodComparison
            metrics={["expense", "cashOut", "debtService", "count"]}
            refreshKey={refreshKey}
          />

          <div className="flex flex-col gap-5">
            <SectionHeader icon={<CalendarDays size={20} />} title={t("By day", "Theo ngày")} />

            {/* Chi tiết từng ngày tách thành mục riêng. Trước đây nó nằm nhét
                dưới biểu đồ xu hướng, nên một thẻ vừa là biểu đồ vừa là bảng tra
                cứu — hai việc khác nhau trong cùng một khung. */}
            <div className="bg-[var(--color-surface)] rounded-2xl p-5 md:p-6 border border-[var(--color-border)] flex flex-col gap-4 min-w-0">
              <header>
                <h4 className="c-h5 text-[var(--color-text)]">
                  {t("Day by day", "Chi tiết theo ngày")}
                </h4>
                <p className="text-xs text-[var(--color-text-faint)] mt-1">
                  {t(
                    "days with spending are highlighted",
                    "ngày đã có chi tiêu được tô đậm"
                  )}
                </p>
              </header>
              {/* Chọn ngày bằng dải nút thay vì bấm vào điểm trên biểu đồ: chấm
                  chỉ rộng 3px, trên điện thoại gần như không trúng. Nút thật thì
                  đủ 44px, và ngày đã có chi tiêu được tô đậm để dễ nhắm. */}
              <div>
                <p className="text-xs text-[var(--color-text-muted)] mb-2">
                  {t("Pick a day to see its transactions", "Chọn một ngày để xem chi tiết")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dailySeries.map((d) => {
                    const iso = `${selectedMonth}-${d.name}`;
                    const active = selectedDay === iso;
                    const hasSpend = d.amount > 0;
                    return (
                      <button
                        key={d.name}
                        onClick={() => setSelectedDay(active ? null : iso)}
                        className={`min-w-11 h-11 px-2 flex items-center justify-center rounded-xl text-xs font-semibold tabular-nums border transition-colors ${
                          active
                            ? "bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)]"
                            : hasSpend
                              ? "bg-[var(--color-surface-2)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]"
                              : "bg-transparent text-[var(--color-text-faint)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]"
                        }`}
                      >
                        {Number(d.name)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedDay && (
                <div>
                  <DayTransactionsCard
                    date={selectedDay}
                    refreshKey={refreshKey}
                    onAddTransaction={() => addOn(selectedDay)}
                  />
                  <button
                    onClick={() => setSelectedDay(null)}
                    className="mt-3 min-h-11 px-1 text-xs text-[var(--color-text-muted)] underline underline-offset-2 hover:text-[var(--color-text)]"
                  >
                    {t("Close day detail", "Đóng chi tiết ngày")}
                  </button>
                </div>
              )}
            </div>

            {/* Ba lát cắt về NHỊP: theo ngày, theo ngày trong tháng, theo năm. */}
            <GlassCard>
              <CardHead
                icon={Receipt}
                tone="spend"
                title={countHeadline}
                subtitle={t(
                  `Transactions per day, ${mm}/${year} · spending alone cannot tell one big purchase from twenty small ones`,
                  `Số giao dịch mỗi ngày, ${mm}/${year} · chỉ nhìn số tiền thì không phân biệt được một khoản lớn với hai mươi khoản nhỏ`
                )}
                wrap
              />
              <PillBars
                data={countPills.data}
                max={countPills.max}
                height={190}
                ariaLabel={t(`Transactions per day in ${mm}/${year}`, `Số giao dịch mỗi ngày ${mm}/${year}`) + (peakCount >= 0 ? `: ${t("busiest day", "đông nhất ngày")} ${Number(dailySeries[peakCount].name)}, ${dailySeries[peakCount].count}` : "")}
              />
            </GlassCard>

            <GlassCard>
              <CardHead
                icon={CalendarRange}
                tone="spend"
                title={domHeadline}
                subtitle={t(
                  "Spending by day of the month, last 12 months stacked — fixed-date bills show up as spikes",
                  "Chi theo ngày trong tháng, cộng dồn 12 tháng — khoản rơi vào ngày cố định sẽ nhô lên thành cột"
                )}
                wrap
              />
              <PillBars
                data={domPills.data}
                max={domPills.max}
                height={190}
                ariaLabel={t("Spending by day of the month, last 12 months", "Chi theo ngày trong tháng, 12 tháng qua") + (peakDom >= 0 ? `: ${t("peak", "cao nhất")} ${t("day", "ngày")} ${Number(dayOfMonth[peakDom].name)} ${money(dayOfMonth[peakDom].amount)}` : "")}
              />
            </GlassCard>
          </div>

          <div className="flex flex-col gap-5">
            <SectionHeader icon={<Calendar size={20} />} title={t("By month", "Theo tháng")} />

            {/* Cột chồng 12 tháng: các nhóm CHÍNH LÀ đối tượng so sánh, nên bốn
                nhóm lớn nhất (API xếp theo tổng cả 12 tháng — thứ tự cố định)
                mỗi nhóm một màu phân loại, phần đuôi gộp "Khác". Bỏ đường tổng
                nét đứt: tổng đã là đỉnh cột, chỉ ghi số ở tháng đang xem. */}
            <ChartCard
              title={monthlyHeadline}
              subtitle={t(
                `Spending per month by category, 12 months to ${mm}/${year} · number = ${mm} total`,
                `Chi mỗi tháng theo nhóm, 12 tháng tới ${mm}/${year} · số trên cột = tổng ${mm}`
              )}
              keys={monthlyCategoryKeys.map((k, i) => ({
                label: groupName(k),
                color: k === OTHER_KEY ? VIZ.other : catColor(i),
                shape: "bar" as const,
              }))}
            >
              {monthlyCategoryKeys.length === 0 ? (
                <p className="text-sm text-[var(--color-text-muted)]">
                  {t("No expenses in the last 12 months.", "12 tháng qua chưa có khoản chi nào.")}
                </p>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyBreakdown} margin={{ top: 18, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="name" {...monthAxis(monthlyBreakdown.map((d) => String(d.name)))} />
                      <YAxis {...yAxis(money)} />
                      <Tooltip {...TOOLTIP} content={<StackedMonthTooltip otherKey={OTHER_KEY} otherLabel={t("Other", "Khác")} />} />
                      {monthlyCategoryKeys.map((key, i) => (
                        <Bar
                          key={key}
                          dataKey={key}
                          stackId="cat"
                          name={groupName(key)}
                          fill={key === OTHER_KEY ? VIZ.other : catColor(i)}
                          {...STACK_GAP}
                          maxBarSize={BAR.maxBarSize}
                          radius={key === lastKey ? BAR.radius : 0}
                          label={key === topKeyAtCur ? stackTotalAt(drawnIndex(monthlyBreakdown, key, curMonthIdx), curMonthTotal, money) : undefined}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="flex flex-col gap-5">
            <SectionHeader icon={<CalendarCheck size={20} />} title={t("By year", "Theo năm")} />

            <GlassCard>
              <CardHead
                icon={CalendarCheck}
                tone="spend"
                title={yearlyHeadline}
                subtitle={t(
                  "Total spending per year, every year on record · the current year is still running",
                  "Tổng chi mỗi năm, mọi năm đã có dữ liệu · năm nay vẫn đang chạy nên chưa trọn"
                )}
                wrap
              />
              {yearlySeries.length === 0 ? (
                <p className="c-pace-cap" style={{ margin: "16px 0" }}>{t("No spending recorded yet.", "Chưa ghi khoản chi nào.")}</p>
              ) : (
                <PillBars
                  data={yearPills.data}
                  max={yearPills.max}
                  height={190}
                  ariaLabel={t("Spending per year: ", "Chi mỗi năm: ") + yearlySeries.map((y) => `${y.name} ${money(y.amount)}`).join(", ")}
                />
              )}
            </GlassCard>
          </div>

          <ExpenseGroupAnalysis refreshKey={refreshKey} preferredGroup={topSlice?.name} />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ChartCard
              title={merchantHeadline}
              subtitle={t(`Top 5 merchants, ${mm}/${year}`, `5 nơi chi nhiều nhất, ${mm}/${year}`)}
            >
              {topMerchants.length === 0 ? (
                <p className="text-[var(--color-text-muted)] text-sm">
                  {t(
                    "No spending recorded this month yet — scan a receipt or add one by hand.",
                    "Tháng này chưa ghi khoản chi nào — quét hoá đơn hoặc thêm tay một khoản."
                  )}
                </p>
              ) : (
                <RankList rows={merchantRows} format={formatVND} />
              )}
            </ChartCard>

            <div className="bg-[var(--color-surface)] rounded-2xl p-5 md:p-6 border border-[var(--color-border)] md:col-span-2 flex flex-col gap-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="c-h5 text-[var(--color-text)]">{t("Recent Transactions", "Giao dịch chi tiêu gần đây")}</h4>
                <button
                  onClick={() => setIsIncompleteOpen(true)}
                  className="c-btn c-btn-secondary c-btn-sm min-h-11"
                >
                  <ListChecks size={14} />
                  {t("Fill in sub-categories", "Bổ sung danh mục con")}
                </button>
              </div>
              {recentTransactions.length === 0 ? (
                <p className="text-[var(--color-text-muted)] text-sm">{t("No expenses this month.", "Chưa có giao dịch chi tiêu tháng này.")}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {/* Biến vòng lặp đặt tên `tx`, không phải `t` — `t` là hàm dịch,
                      đặt trùng thì không gọi được t() bên trong dòng nào cả. */}
                  {recentTransactions.map(tx => {
                    const gaps = [
                      tx.missing.subGroup && t("no sub-category", "thiếu danh mục con"),
                      tx.missing.paymentMethod && t("no payment method", "thiếu cách trả"),
                      tx.missing.items && t("no line items", "chưa có dòng hàng"),
                    ].filter(Boolean) as string[];
                    return (
                      <div key={tx.id} className="bg-[var(--color-surface-2)] px-4 py-3 rounded-xl min-w-0">
                        <div className="flex justify-between items-start gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--color-text)] truncate" title={tx.supplier}>{tx.supplier}</div>
                            <div className="text-xs text-[var(--color-text-faint)] mt-0.5">
                              {tx.date} · {tx.category}{tx.subGroup ? ` · ${tx.subGroup}` : ""}
                            </div>
                          </div>
                          <div className="shrink-0 text-sm font-bold text-[var(--color-text)] tabular-nums whitespace-nowrap">{formatVND(tx.amount)}</div>
                        </div>
                        {gaps.length > 0 && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                            <AlertCircle size={13} className="shrink-0 text-[var(--color-warning)]" aria-hidden />
                            {gaps.join(" · ")}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
