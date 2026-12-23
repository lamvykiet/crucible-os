"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, LayoutGrid, Pencil, Receipt } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { useAccounts } from "@/lib/useAccounts";
import { formatVND } from "@/lib/formatMoney";
import { groupIcon, rankGroups, OTHER_KEY } from "@/lib/groupViz";
import { dec, dm, wordMoney } from "@/lib/vizMoney";
import type { CSSProperties } from "react";
import { CardHead, GlassCard, Segmented } from "@/components/charts/GlassCard";
import PillBars, { type PillBar } from "@/components/charts/PillBars";
import SegRing from "@/components/charts/SegRing";
import PetalChart, { type Petal } from "@/components/charts/PetalChart";
import ProgressRing, { type RingTone } from "@/components/charts/ProgressRing";
import { en } from "@/lib/plural";
import { DEBT_CATEGORY_GROUP } from "@/lib/debtTransactions";
import { INCOME_CATEGORIES } from "@/lib/financeCategories";
import NetWorthCard from "@/components/finance/NetWorthCard";
import FinanceBrief, { type BriefProps } from "@/components/finance/FinanceBrief";
import TxLine from "@/components/finance/TxLine";
import type { Density } from "@/lib/useDensity";

/**
 * Phần đầu của Tài chính › Tổng quan theo demo `thiet-ke/apple-glass/demo.html` (view `taichinh`):
 * đầu trang (ngày + câu kết luận) · Chi tiêu tháng · cột 6 tháng · Chi theo nhóm
 * (Tuần/Tháng/Năm) · So với ngân sách (cánh hoa) · hoá đơn chờ duyệt · sổ giao
 * dịch gần đây.
 *
 * Mọi số đến từ API sẵn có: `dashboard` (truyền vào qua `data`), `compare`
 * (cùng kỳ tháng trước, tuần/năm), `transaction/drafts`, `history`. Không số
 * nào được bịa; thiếu nguồn thì thẻ ở trạng thái rỗng và nói việc cần làm.
 */

export interface OverviewDash {
  month: string;
  monthlyIncome: number;
  monthlyExpense: number;
  debtPrincipal?: number;
  transactionCount: number;
  elapsedDays: number;
  daysInMonth: number;
  ytdSeries: { name: string; income: number; expense: number }[];
  categoryBreakdown: { group: string; amount: number }[];
  budgetVsActual: { group: string; budget: number; actual: number; remaining: number }[];
  totalBudget: number;
  /** Mục tiêu thu theo nhóm (`remaining` âm = vượt mục tiêu). Thiếu = chưa có. */
  incomeBudgetVsActual?: { group: string; budget: number; actual: number; remaining: number }[];
  totalIncomeBudget?: number;
}

interface Bucket {
  from: string;
  to: string;
  expense: number;
  income: number;
  byCategory: { group: string; amount: number }[];
}
interface Compare {
  anchor: string;
  current: Bucket;
  previous: Bucket;
}
interface Draft {
  id: string;
  date: string | null;
  supplier: string | null;
  categoryGroup: string | null;
  totalAmount: number | null;
  createdAt: string;
}
interface Tx {
  id: string;
  date: string;
  type: string;
  supplier: string;
  amount: number;
  category: string;
  subGroup: string;
  accountId: string | null;
}

type Period = "week" | "month" | "year";
type HeroP = "m" | "q" | "y";

const BUDGET_PALETTE = [1, 2, 3, 4, 6, 5];
const MAX_PETALS = 8;

export default function FinanceOverview({
  data,
  month,
  isCurrentMonth,
  focusDate,
  refreshKey,
  monthPicker,
  today,
  onNavigate,
  onReview,
  density,
  onDensity,
  brief,
}: {
  data: OverviewDash;
  month: string;
  isCurrentMonth: boolean;
  focusDate: string | null;
  refreshKey: number;
  monthPicker: ReactNode;
  /** Khối "Hôm nay" — vẽ ngay dưới hàng chọn kỳ, trước lưới thẻ tháng. */
  today?: ReactNode;
  onNavigate?: (tab: string) => void;
  onReview: () => void;
  density: Density;
  onDensity: (d: Density) => void;
  /** Phần của chế độ Gọn mà trang cha đang giữ số liệu. */
  brief: Pick<BriefProps, "debtRatio" | "drafts" | "gapsFailed" | "onRetry" | "blankDays" | "missingSubGroup" | "onIncomplete" | "onAdd">;
}) {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const { label } = useCategories();
  const accounts = useAccounts();
  const catLabel = (name: string) => (name === OTHER_KEY ? t("Other", "Khác") : label(name));

  const [yearStr, monthStr] = month.split("-");
  const mNo = Number(monthStr);
  const prevNo = mNo === 1 ? 12 : mNo - 1;
  const el = data.elapsedDays;
  const dim = data.daysInMonth || 30;
  const partial = isCurrentMonth && el < dim;
  const pace = partial ? el / dim : null;

  // ---- Nguồn phụ: so sánh cùng kỳ, danh sách nháp, sổ gần đây -----------------
  const [cmp, setCmp] = useState<Record<string, Compare | "err">>({});
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [period, setPeriod] = useState<Period>("month");
  const [bmode, setBmode] = useState<"cost" | "revenue">("cost");
  const [heroP, setHeroP] = useState<HeroP>("m");

  // Tháng đã trọn thì so CẢ tháng với cả tháng: `focusDate` khi đó là ngày cuối có
  // ghi sổ (vd 24/11), lấy nó làm mốc là cắt tháng trước ở ngày 24 mà đặt cạnh số
  // của nguyên tháng này.
  const anchor = isCurrentMonth && focusDate ? focusDate : `${month}-${String(dim).padStart(2, "0")}`;
  // Kết quả lưu theo khoá (kỳ · ngày soi · lần tải) — đổi tháng hay ghi sổ xong
  // thì khoá đổi, số cũ tự bị bỏ mà không cần effect xoá state.
  const keyOf = (kind: Period) => `${kind}|${anchor}|${refreshKey}`;

  // Cùng kỳ tháng trước luôn cần cho câu kết luận + thẻ Chi tiêu; tuần/năm tải
  // khi người dùng chọn công tắc.
  useEffect(() => {
    const c = new AbortController();
    const kinds: Period[] = Array.from(new Set<Period>(["month", period, ...(heroP === "y" ? (["year"] as Period[]) : [])]));
    for (const kind of kinds) {
      const k = `${kind}|${anchor}|${refreshKey}`;
      fetch(`/api/finance/compare?period=${kind}&date=${anchor}`, { signal: c.signal })
        .then((r) => r.json())
        .then((j) => setCmp((prev) => ({ ...prev, [k]: j?.success ? (j.data as Compare) : "err" })))
        .catch(() => { if (!c.signal.aborted) setCmp((prev) => ({ ...prev, [k]: "err" })); });
    }
    return () => c.abort();
  }, [period, heroP, anchor, refreshKey]);
  const cmpOf = (kind: Period) => {
    const v = cmp[keyOf(kind)];
    return v && v !== "err" ? v : null;
  };
  const loadingPeriod = cmp[keyOf(period)] === undefined;

  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/transaction/drafts", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => { if (j?.success) setDrafts(j.drafts ?? []); })
      .catch(() => {});
    return () => c.abort();
  }, [refreshKey]);

  const isBrief = density === "brief";
  useEffect(() => {
    if (isBrief) return; // danh sách này chỉ có ở bản đầy đủ
    const c = new AbortController();
    fetch(`/api/finance/history?month=${month}`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => { if (j?.success) setTxs((j.data ?? []).slice(0, 6)); else setTxs([]); })
      .catch(() => {});
    return () => c.abort();
  }, [month, refreshKey, isBrief]);

  // ---- Chi tiêu tháng: so với cùng kỳ tháng trước ----------------------------
  const prevSame = cmpOf("month")?.previous.expense ?? null;
  const pct =
    prevSame !== null && prevSame > 0
      ? Math.round(((data.monthlyExpense - prevSame) / prevSame) * 100)
      : null;
  const few = data.transactionCount < 5;

  const budgetRows = data.budgetVsActual.filter((b) => b.budget > 0);
  const hasBudget = budgetRows.length > 0 && data.totalBudget > 0;
  const budgetSpent = budgetRows.reduce((s, b) => s + b.actual, 0);
  const budgetTotal = budgetRows.reduce((s, b) => s + b.budget, 0);
  // Ngân sách nhóm nợ tính cả tiền gốc, con số chi tiêu lớn thì không. Không nói ra là
  // "25,2tr" đứng cạnh "140% của 21,6tr" và người đọc chia lại ra 117%.
  const principalInBudget = budgetRows.some((b) => b.group === DEBT_CATEGORY_GROUP) ? data.debtPrincipal ?? 0 : 0;
  const usedPct = hasBudget ? Math.round((budgetSpent / budgetTotal) * 100) : null;

  // ---- Cột 6 tháng -----------------------------------------------------------
  const six = data.ytdSeries.slice(-6);
  const bars = (() => {
    const items = six.map((m, i) => {
      const mm = Number(m.name.slice(5, 7));
      const isLast = i === six.length - 1;
      const empty = m.expense === 0 && m.income === 0;
      return { key: m.name, mm, v: empty ? null : m.expense, partial: isLast && partial };
    });
    const complete = items.filter((x) => x.v !== null && !x.partial) as { key: string; mm: number; v: number; partial: boolean }[];
    const enough = complete.length >= 2;
    const peak = enough ? complete.reduce((a, b) => (b.v > a.v ? b : a)) : null;
    const avg = enough ? complete.reduce((s, x) => s + x.v, 0) / complete.length : null;
    const maxV = Math.max(1, ...items.map((x) => x.v ?? 0));
    const maxM = maxV / 1e6;
    const nice = Math.max(4, Math.ceil((maxM * 1.05) / 4) * 4);
    return { items, complete, enough, peak, avg, nice };
  })();

  const tr = (n: number) => dec(n / 1e6, vi, n < 1e6 ? 2 : 1);
  // Tháng đang chạy đã vượt mọi tháng trọn thì nó mới là tin: nói "tháng 10 nhiều
  // nhất" ngay cạnh cột tháng 12 cao gấp đôi là sai với chính hình vẽ.
  const running = bars.items.find((x) => x.partial && x.v !== null);
  const runningTops = bars.peak && running && running.v !== null && running.v > bars.peak.v ? running : null;
  const pillData: PillBar[] = bars.items.map((x) => ({
    key: x.key,
    x: `${t("M", "T")}${x.mm}`,
    sx: x.partial ? t(`to ${dm(anchor)}`, `tới ${dm(anchor)}`) : undefined,
    v: x.v,
    lab: x.v === null ? "–" : tr(x.v),
    accent: !!bars.peak && !runningTops && x.key === bars.peak.key,
    partial: x.partial,
  }));
  const sixTitle = runningTops
    ? t(
        `Month ${runningTops.mm} already tops the last ${six.length} months: ${wordMoney(runningTops.v ?? 0, vi)}`,
        `Tháng ${runningTops.mm} mới tới ngày ${anchor.slice(8)} đã chi nhiều nhất ${six.length} tháng: ${wordMoney(runningTops.v ?? 0, vi)}`
      )
    : bars.peak
    ? t(
        `Month ${bars.peak.mm} was the biggest of the last ${six.length}: ${wordMoney(bars.peak.v, vi)}`,
        `Tháng ${bars.peak.mm} chi nhiều nhất ${six.length} tháng: ${wordMoney(bars.peak.v, vi)}`
      )
    : t(
        `${bars.complete.length} finished month${bars.complete.length === 1 ? "" : "s"} so far — not enough to compare`,
        `Mới có ${bars.complete.length} tháng đã trọn — chưa đủ để so sánh`
      );
  const sixSub =
    bars.peak && bars.avg !== null
      ? t(
          `${bars.peak.v >= bars.avg ? "Above" : "Below"} the ${bars.complete.length}-month average (${tr(bars.avg)}m) by about ${wordMoney(Math.abs(bars.peak.v - bars.avg), vi)}`,
          `${bars.peak.v >= bars.avg ? "Cao" : "Thấp"} hơn trung bình ${bars.complete.length} tháng đủ (${tr(bars.avg)} tr) khoảng ${wordMoney(Math.abs(bars.peak.v - bars.avg), vi)}`
        )
      : partial
        ? t("The dashed column is the month still running", "Cột viền đứt là tháng đang chạy, chưa trọn")
        : t("Spending per month", "Chi tiêu theo tháng");

  // ---- Chi theo nhóm ---------------------------------------------------------
  const groupSource: { name: string; value: number }[] | null =
    period === "month"
      ? data.categoryBreakdown.map((c) => ({ name: c.group, value: c.amount }))
      : cmpOf(period)
        ? cmpOf(period)!.current.byCategory.map((c) => ({ name: c.group, value: c.amount }))
        : null;
  const ranked = groupSource ? rankGroups(groupSource, 5) : [];
  const ringTotal = ranked.reduce((s, g) => s + g.value, 0);
  const periodWord =
    period === "week"
      ? t("this week", "tuần này")
      : period === "year"
        ? t(`${yearStr}`, `năm ${yearStr}`)
        : t(`month ${mNo}`, `tháng ${mNo}`);
  const top1 = ranked.find((g) => g.key !== OTHER_KEY) ?? ranked[0];
  // Một nhóm duy nhất = "100%" là hiển nhiên, không phải kết luận. `transactionCount`
  // đếm cả khoản thu trong tháng nên không đủ để bắt ca "mới có 1 khoản chi".
  const oneGroup = ranked.length < 2;
  const groupTitle =
    period === "month" && few && ringTotal > 0
      ? t(
          `Only ${en(data.transactionCount, "entry", "entries")} so far, too few to compare groups`,
          `Mới ghi ${data.transactionCount} khoản, chưa đủ để so các nhóm`
        )
      : ringTotal > 0 && oneGroup && top1
      ? t(
          `Only one group so far (${catLabel(top1.name)}), too few to compare`,
          `Mới có một nhóm chi (${catLabel(top1.name)}), chưa đủ để so cơ cấu`
        )
      : ringTotal > 0 && top1
      ? t(
          `${catLabel(top1.name)} is ${Math.round((top1.value / ringTotal) * 100)}% of spending ${periodWord}`,
          `${catLabel(top1.name)} chiếm ${Math.round((top1.value / ringTotal) * 100)}% chi ${periodWord}`
        )
      : t(`Spending by group, ${periodWord}`, `Chi theo nhóm, ${periodWord}`);

  // ---- So với ngân sách ------------------------------------------------------
  // Màu cánh theo thứ hạng chi của tháng — cùng nhóm thì cùng màu với vòng cung
  // "Chi theo nhóm" ở trên; nhóm chưa chi lấy màu còn lại trong bảng sáu màu.
  const monthRank = rankGroups(data.categoryBreakdown.map((c) => ({ name: c.group, value: c.amount })), 5);
  const petalColor = (group: string, i: number) =>
    monthRank.find((g) => g.name === group)?.color ?? BUDGET_PALETTE[(i + 3) % BUDGET_PALETTE.length];
  // Công tắc Chi phí / Doanh thu: nguồn cánh hoa và danh sách vòng đổi theo.
  const rev = bmode === "revenue";
  const pRows = (rev ? data.incomeBudgetVsActual ?? [] : data.budgetVsActual).filter((b) => b.budget > 0);
  const pHas = pRows.length > 0 && (rev ? data.totalIncomeBudget ?? 0 : data.totalBudget) > 0;
  const pSpent = pRows.reduce((s, b) => s + b.actual, 0);
  const pTotal = pRows.reduce((s, b) => s + b.budget, 0);
  const petals: Petal[] = (() => {
    const sorted = [...pRows].sort((a, b) => b.budget - a.budget);
    const head = sorted.slice(0, sorted.length > MAX_PETALS ? MAX_PETALS - 1 : MAX_PETALS);
    const tail = sorted.slice(head.length);
    const out: Petal[] = head.map((b, i) => ({
      key: b.group, name: b.group, spent: b.actual, budget: b.budget, color: petalColor(b.group, i),
    }));
    if (tail.length > 0) {
      out.push({
        key: OTHER_KEY, name: OTHER_KEY,
        spent: tail.reduce((s, b) => s + b.actual, 0), budget: tail.reduce((s, b) => s + b.budget, 0), color: 5,
      });
    }
    return out;
  })();

  // Chưa có ngân sách: cánh mờ từ các nhóm đã chi trong tháng, KHÔNG kèm số.
  // Chế độ Doanh thu: chưa có số thu theo nhóm trong dashboard, nên cánh mờ lấy
  // tên các nhóm thu chuẩn — chỉ là khung, không số.
  const ghost: Petal[] = rev
    ? INCOME_CATEGORIES.map((name, i) => ({ key: name, name, spent: 0, budget: 0, color: [1, 2, 3, 4, 6][i % 5] }))
    : rankGroups(data.categoryBreakdown.map((c) => ({ name: c.group, value: c.amount })), 5)
        .slice(0, 6)
        .map((g) => ({ key: g.key, name: g.name, spent: 0, budget: 0, color: g.color }));
  const frac = (p: Petal) => (p.budget > 0 ? p.spent / p.budget : 0);
  const overs = petals.filter((p) => frac(p) > 1).sort((a, b) => frac(b) - frac(a));
  const quick = rev || pace === null ? [] : petals.filter((p) => frac(p) <= 1 && frac(p) > pace);
  const budgetTitle = rev
    ? !pHas
      ? t(`No income target set for month ${mNo}`, `Tháng ${mNo} chưa có mục tiêu thu`)
      : overs.length > 0
        ? t(
            `${catLabel(overs[0].name)} is ${Math.round((frac(overs[0]) - 1) * 100)}% above its income target`,
            `${catLabel(overs[0].name)} vượt mục tiêu thu ${Math.round((frac(overs[0]) - 1) * 100)}%`
          )
        : t(
            `Income so far: ${Math.round((pSpent / pTotal) * 100)}% of the month's target`,
            `Đã thu ${Math.round((pSpent / pTotal) * 100)}% mục tiêu thu của tháng`
          )
    : !hasBudget
    ? t(`No budget set for month ${mNo}`, `Tháng ${mNo} chưa có ngân sách`)
    : overs.length > 0
      ? t(
          `Against budget: ${catLabel(overs[0].name)} is ${Math.round((frac(overs[0]) - 1) * 100)}% over${quick.length ? `, ${quick.length} more ahead of pace` : ""}`,
          `So với ngân sách: ${catLabel(overs[0].name)} vượt ${Math.round((frac(overs[0]) - 1) * 100)}%${quick.length ? `, ${quick.length} nhóm khác quá nhịp` : ""}`
        )
      : quick.length > 0
        ? t(`${quick.length} group${quick.length > 1 ? "s are" : " is"} ahead of budget pace`, `${quick.length} nhóm đang quá nhịp ngân sách`)
        : few
          ? t(
              `Only ${en(data.transactionCount, "entry", "entries")} so far, too few to judge the budget`,
              `Mới ghi ${data.transactionCount} khoản, chưa đủ để so với ngân sách`
            )
          : t(`All ${petals.length} budgeted groups are within limits`, `Cả ${petals.length} nhóm có ngân sách đều trong hạn mức`);
  const budgetSub = rev
    ? pHas
      ? t(
          `Received / target, month ${mNo} · ${tr(pSpent)} / ${tr(pTotal)}m`,
          `Đã thu / mục tiêu tháng ${mNo} · ${tr(pSpent)} / ${tr(pTotal)} triệu ₫`
        )
      : t("Income target per group will show here", "Mục tiêu thu theo nhóm sẽ hiện ở đây")
    : hasBudget
    ? t(
        `Spent / budget, month ${mNo} · ${tr(budgetSpent)} / ${tr(budgetTotal)}m`,
        `Đã chi / ngân sách tháng ${mNo} · ${tr(budgetSpent)} / ${tr(budgetTotal)} triệu ₫`
      )
    : t("Budget per group will show here", "Ngân sách theo nhóm sẽ hiện ở đây");
  const short = (n: number) => (n >= 1e6 ? `${dec(n / 1e6, vi, 1).replace(/[.,]0$/, "")}${vi ? "tr" : "m"}` : `${Math.round(n / 1e3)}k`);

  const statusOf = (p: Petal): { tone: RingTone; cls: string; text: string } => {
    const f = frac(p);
    if (rev) {
      if (f > 1) return { tone: "good", cls: "g", text: t(`▲ +${Math.round((f - 1) * 100)}% over target`, `▲ Vượt ${Math.round((f - 1) * 100)}%`) };
      if (f === 1) return { tone: "good", cls: "g", text: t("Target met", "Đạt mục tiêu") };
      return { tone: "ok", cls: "", text: t("Below target", "Chưa đạt") };
    }
    if (f > 1) return { tone: "over", cls: "x", text: t(`Over ${Math.round((f - 1) * 100)}%`, `Vượt ${Math.round((f - 1) * 100)}%`) };
    if (pace !== null && f > pace) return { tone: "warn", cls: "w", text: t("Ahead of pace", "Quá nhịp") };
    return { tone: "ok", cls: "", text: pace !== null ? t("On pace", "Trong nhịp") : t("Within budget", "Trong hạn mức") };
  };

  // ---- Hoá đơn chờ duyệt -----------------------------------------------------
  const pendingTop = [...drafts].reverse().slice(0, 3);
  const acctName = (id: string | null) => (id ? accounts.find((a) => a.id === id)?.name ?? "" : "");

  const remaining = hasBudget ? budgetTotal - budgetSpent : null;
  const loc = vi ? "vi-VN" : "en-US";
  const numV = (n: number) => n.toLocaleString(loc);

  // ---- Khối đặc Chi tiêu: Tháng / Quý / Năm ----------------------------------
  const yNo = Number(yearStr);
  const shiftM = (y: number, m: number, d: number): [number, number] => {
    const tt = y * 12 + (m - 1) + d;
    return [Math.floor(tt / 12), (tt % 12) + 1];
  };
  const keyYM = (ym: [number, number]) => `${ym[0]}-${String(ym[1]).padStart(2, "0")}`;
  const rowSum = (ms: [number, number][], f: "expense" | "income") =>
    ms.reduce((acc, ym) => acc + (data.ytdSeries.find((r) => r.name === keyYM(ym))?.[f] ?? 0), 0);
  const qNo = Math.floor((mNo - 1) / 3) + 1;
  const qStart = (qNo - 1) * 3 + 1;
  const qMonths = Array.from({ length: mNo - qStart + 1 }, (_, i) => shiftM(yNo, qStart, i));
  const qDone = partial ? qMonths.length - 1 : qMonths.length; // tháng trọn của quý
  const qPrevMonths = Array.from({ length: 3 }, (_, i) => shiftM(yNo, qStart, i - 3));
  const qExp = rowSum(qMonths, "expense");
  const qInc = rowSum(qMonths, "income");
  const qCurC = rowSum(qMonths.slice(0, qDone), "expense");
  const qPrevC = rowSum(qPrevMonths.slice(0, qDone), "expense");
  const qPct = qDone >= 1 && qPrevC > 0 ? Math.round(((qCurC - qPrevC) / qPrevC) * 100) : null;
  const cmpYear = cmpOf("year");
  const yearLoading = cmp[keyOf("year")] === undefined;
  const yExp = cmpYear?.current.expense ?? null;
  const yPrev = cmpYear?.previous.expense ?? null;
  const yPct = yExp !== null && yPrev !== null && yPrev > 0 ? Math.round(((yExp - yPrev) / yPrev) * 100) : null;
  const yMonthsElapsed = mNo - 1 + (partial ? el / dim : 1);

  const wordOf = (p: number | null, prevName: string) =>
    p === null
      ? null
      : Math.abs(p) < 3
        ? t(`About level with ${prevName}`, `Chi ngang ${prevName}`)
        : p > 0
          ? t(`Spending more than ${prevName}`, `Chi hơn ${prevName}`)
          : t(`Spending less than ${prevName}`, `Chi ít hơn ${prevName}`);
  const deltaEl = (p: number | null, vs: string, prevAmt: number | null) =>
    p === null || prevAmt === null ? null : Math.abs(p) < 3 ? (
      <>{t("About the same as", "Ngang với")} {vs} ({formatVND(prevAmt)})</>
    ) : (
      <>
        <b className={p > 0 ? "bad" : "good"}>{p > 0 ? "▲ +" : "▼ −"}{Math.abs(p)}%</b> {t("vs", "so với")} {vs} ({formatVND(prevAmt)})
      </>
    );
  const dash = "–";

  // Đã vượt cả hạn mức thì nói thẳng là vượt; "hơi quá nhịp" chỉ dành cho lệch nhỏ.
  const ahead = usedPct !== null && pace !== null ? usedPct - Math.round(pace * 100) : 0;
  const paceWord =
    usedPct === null
      ? null
      : pace !== null && usedPct <= 100
        ? ahead > 5
          ? ahead > 20
            ? t("well ahead of pace", "quá nhịp nhiều")
            : t("a little ahead of pace", "hơi quá nhịp")
          : usedPct - Math.round(pace * 100) < -5
            ? t("under pace", "dưới nhịp")
            : t("on pace", "đúng nhịp")
        : usedPct > 100
          ? t("over budget", "đã vượt ngân sách")
          : t("within budget", "trong ngân sách");

  const hero = (() => {
    if (heroP === "q") {
      const ledeQ = qPct === null
        ? t("Early in the quarter, too soon to compare", "Mới đầu quý, chưa đủ để so với quý trước")
        : wordOf(qPct, t("last quarter", "quý trước"));
      return {
        title: t(`Spending, Q${qNo}`, `Chi tiêu Quý ${qNo}`),
        lede: ledeQ,
        big: qExp as number | null,
        delta: deltaEl(qPct, t(`the same months of Q${qNo === 1 ? 4 : qNo - 1}`, `${qDone} tháng đầu quý ${qNo === 1 ? 4 : qNo - 1}`), qPct === null ? null : qPrevC),
        deltaNote: qPct === null ? null : t(`Compares finished months only (${qDone}).`, `Chỉ so các tháng đã trọn (${qDone}).`),
        income: qInc as number | null,
        l2: t("Average per month", "Trung bình mỗi tháng"),
        v2: qDone >= 1 ? `${numV(Math.round(qCurC / qDone))} ₫` : null,
        v2empty: t("Not enough full months", "Chưa đủ tháng trọn"),
        bar: false,
        sub: t(`Q${qNo}/${yearStr}${partial ? ` · up to ${el}/${mNo}` : ""}`, `Quý ${qNo}/${yearStr}${partial ? ` · tính tới ${el}/${mNo}` : ""}`),
      };
    }
    if (heroP === "y") {
      const ledeY = yearLoading ? t("Working it out…", "Đang tính…") : yExp === null ? t("Could not load this year", "Chưa đọc được cả năm") : wordOf(yPct, t("last year", "cùng kỳ năm ngoái")) ?? t("Spending this year", "Chi tiêu từ đầu năm");
      return {
        title: t(`Spending, ${yearStr}`, `Chi tiêu năm ${yearStr}`),
        lede: ledeY,
        big: yExp,
        delta: deltaEl(yPct, t(`the same period of ${yNo - 1}`, `cùng kỳ ${yNo - 1}`), yPrev),
        deltaNote: null,
        income: cmpYear?.current.income ?? null,
        l2: t("Average per month", "Trung bình mỗi tháng"),
        v2: yExp !== null ? `${numV(Math.round(yExp / yMonthsElapsed))} ₫` : null,
        v2empty: dash,
        bar: false,
        sub: t(`${yearStr}${partial ? ` · up to ${el}/${mNo}` : ""}`, `Năm ${yearStr}${partial ? ` · tính tới ${el}/${mNo}` : ""}`),
      };
    }
    const ledeM = few
      ? t(
          `Only ${en(data.transactionCount, "entry", "entries")} so far, too few to compare`,
          `Mới ghi ${data.transactionCount} khoản, chưa đủ để so sánh`
        )
      : [wordOf(pct, t(`month ${prevNo}`, `tháng ${prevNo}`)), paceWord].filter(Boolean).join(", ") ||
        t(`Spending so far in month ${mNo}`, `Chi tiêu tới nay trong tháng ${mNo}`);
    return {
      title: t(`Spending, month ${mNo}`, `Chi tiêu tháng ${mNo}`),
      lede: ledeM,
      big: data.monthlyExpense as number | null,
      delta:
        few ? null : pct === null || prevSame === null ? null : deltaEl(pct, t(`the same period in month ${prevNo}`, `cùng kỳ tháng ${prevNo}`), prevSame),
      deltaNote: few ? t("Too few entries to compare with last month", "Chưa đủ giao dịch để so với tháng trước") : pct === null ? t("No same-period figure for last month", "Tháng trước chưa có số cùng kỳ để so") : null,
      income: data.monthlyIncome as number | null,
      l2: t("Left in budget", "Còn lại ngân sách"),
      v2: remaining === null ? null : `${remaining < 0 ? "−" : ""}${numV(Math.abs(remaining))} ₫`,
      v2empty: t("Not set", "Chưa đặt"),
      bar: true,
      sub: t(
        `Month ${mNo}/${yearStr}${partial ? ` · up to ${el}/${mNo}` : ""}`,
        `Tháng ${mNo}/${yearStr}${partial ? ` · tính tới ${el}/${mNo}` : ""}`
      ),
    };
  })();
  const bigStr = hero.big === null ? "" : numV(hero.big);
  const tileOf = (group: string) => `c-tc${monthRank.find((g) => g.name === group)?.color ?? 5}`;
  const wide = drafts.length === 0;
  const draftSum = drafts.reduce((acc, d) => acc + (d.totalAmount ?? 0), 0);
  const draftBlank = drafts.filter((d) => !d.totalAmount).length;
  const heroBtn = (children: ReactNode, cls: string) => (
    <button type="button" className={cls} onClick={onNavigate ? () => onNavigate("expense") : undefined}>{children}</button>
  );

  // Chi tiêu: khối đặc DUY NHẤT của trang, có mặt ở cả hai chế độ.
  const heroCard = (
    <GlassCard variant="solid" className="fin-hero" onOpen={onNavigate ? () => onNavigate("expense") : undefined}>
      <div className="ov-top">
        <div>
          <div className="ov-l">{hero.title}</div>
          <h3 className="ov-h c-serif" style={{ "--fs": "30px" } as CSSProperties}>{heroBtn(hero.lede, "ov-tb")}</h3>
        </div>
        <ChevronRight className="ov-chev" aria-hidden />
      </div>
      <div className={`ov-bnum fb ${bigStr.length > 11 ? "xl" : ""}`}>
        {hero.big === null ? <span className="ov-load">{t("Loading…", "Đang tải…")}</span> : <>{bigStr}<small>₫</small></>}
      </div>
      <div className="ov-n">{hero.delta ?? hero.deltaNote}</div>
      {hero.delta && hero.deltaNote && <div className="ov-n" style={{ marginTop: 2 }}>{hero.deltaNote}</div>}
      <div className="fin-hsplit">
        <div>
          <div className="l">{t("Income", "Thu nhập")}</div>
          <div className="v">{hero.income !== null && hero.income > 0 ? `${numV(hero.income)} ₫` : <span className="none">{t("Not recorded", "Chưa ghi")}</span>}</div>
        </div>
        <div>
          <div className="l">{hero.l2}</div>
          <div className="v">{hero.v2 ?? <span className="none">{hero.v2empty}</span>}</div>
        </div>
      </div>
      {hero.bar && (
        hasBudget && usedPct !== null ? (
          <div className="fin-pace">
            <div className="bar" role="img" aria-label={t(`${usedPct}% of the ${short(budgetTotal)} budget used`, `Đã dùng ${usedPct}% ngân sách ${short(budgetTotal)}`)}>
              <i className={usedPct > 100 ? "over" : ""} style={{ width: `${Math.min(100, usedPct)}%` }} />
              {pace !== null && <u style={{ left: `${pace * 100}%` }} />}
            </div>
            <div className="cp">
              <span>{t("Spent ", "Đã chi ")}<b>{usedPct}%</b> {t("of", "của")} {short(budgetTotal)}
                {principalInBudget > 0 && t(`, incl. ${short(principalInBudget)} loan principal`, `, tính cả ${short(principalInBudget)} trả gốc nợ`)}</span>
              {pace !== null && <span>{t(`Tick: day ${el}/${dim}`, `Vạch: ngày ${el}/${dim}`)}</span>}
            </div>
          </div>
        ) : (
          <p className="ov-n" style={{ marginTop: "auto", paddingTop: 20 }}>
            {t("No budget set for this month, so there is no pace bar.", "Tháng này chưa đặt ngân sách nên chưa có vạch nhịp.")}
          </p>
        )
      )}
    </GlassCard>
  );

  return (
    <>
      {/* Hàng kỳ xem: viên kỳ · chọn tháng · công tắc Tháng/Quý/Năm (tiêu đề trang do thanh công cụ của vỏ vẽ) */}
      <div className="fin-pghd">
        <div className="fin-dens">
          <p className="fin-sub">{hero.sub}</p>
          <Segmented<Density>
            value={density}
            onChange={onDensity}
            label={t("How much to show", "Xem ít hay nhiều")}
            options={[
              { value: "brief", label: t("Brief", "Gọn") },
              { value: "full", label: t("Full", "Đầy đủ") },
            ]}
          />
        </div>
        <div className="fin-pctl">
          {monthPicker}
          <Segmented<HeroP>
            value={heroP}
            onChange={setHeroP}
            label={t("Period", "Kỳ xem")}
            options={[
              { value: "m", label: t("Month", "Tháng") },
              { value: "q", label: t("Quarter", "Quý") },
              { value: "y", label: t("Year", "Năm") },
            ]}
          />
        </div>
      </div>

      {today}

      {isBrief ? (
        <FinanceBrief
          {...brief}
          hero={heroCard}
          month={month}
          isCurrentMonth={isCurrentMonth}
          pace={pace}
          budgets={data.budgetVsActual}
          refreshKey={refreshKey}
          onNavigate={onNavigate}
          onReview={onReview}
          onFull={() => { onDensity("full"); window.scrollTo({ top: 0 }); }}
        />
      ) : (
      <div className="fin">
        {heroCard}

        {/* Cột 6 tháng */}
        <GlassCard className="fin-six" onOpen={onNavigate ? () => onNavigate("expense") : undefined}>
          <CardHead serif title={sixTitle} onOpen={onNavigate ? () => onNavigate("expense") : undefined} />
          <PillBars
            data={pillData}
            max={bars.nice * 1e6}
            refLine={bars.avg !== null ? { value: bars.avg, label: `${t("Avg", "TB")} ${tr(bars.avg)} ${t("m", "tr")}` } : undefined}
            unit={t("m", "tr")}
            height={230}
            yTicks={[bars.nice / 4, bars.nice / 2, bars.nice].map((v) => ({ value: v * 1e6, label: String(Math.round(v)) }))}
            ariaLabel={t("Spending per month, millions of dong: ", "Chi tiêu từng tháng, đơn vị triệu đồng: ") + pillData.map((d) => `${d.x} ${d.lab}`).join(", ")}
          />
          <p className="fin-note">{bars.avg !== null ? t(`Dashed line: average ${tr(bars.avg)} million a month`, `Vạch nét đứt: trung bình ${tr(bars.avg)} triệu mỗi tháng`) : sixSub}</p>
        </GlassCard>

        {/* Chi theo nhóm */}
        <GlassCard className={`fin-donut ${wide ? "wide" : ""}`}>
          <CardHead
            serif
            title={groupTitle}
            wrap
            actions={
              <Segmented<Period>
                value={period}
                onChange={setPeriod}
                label={t("Period", "Kỳ xem")}
                options={[
                  ...(isCurrentMonth ? [{ value: "week" as Period, label: t("Week", "Tuần") }] : []),
                  { value: "month", label: t("Month", "Tháng") },
                  { value: "year", label: t("Year", "Năm") },
                ]}
              />
            }
          />
          {groupSource === null ? (
            <p className="c-pace-cap" style={{ margin: "24px 0" }}>
              {loadingPeriod ? t("Loading…", "Đang tải…") : t("Could not load this period.", "Chưa đọc được kỳ này.")}
            </p>
          ) : ringTotal <= 0 ? (
            <div className="c-empty-box" style={{ padding: "8px 0" }}>
              <div className="ed">{t("No spending in this period yet. Add an expense or scan a receipt and the groups appear here.", "Kỳ này chưa có khoản chi nào. Ghi một khoản chi hoặc quét hoá đơn, các nhóm sẽ hiện ở đây.")}</div>
            </div>
          ) : (
            <div className="c-split">
              <SegRing
                small
                groups={ranked.map((g) => ({ key: g.key, name: g.name, value: g.value, color: g.color, icon: g.key === OTHER_KEY ? LayoutGrid : groupIcon(g.name) }))}
                total={ringTotal}
                centerNum={String(Math.round(((top1?.value ?? 0) / ringTotal) * 100))}
                centerUnit="%"
                caption={top1 ? catLabel(top1.name) : ""}
                ariaLabel={
                  t(`Spent ${wordMoney(ringTotal, vi)} ${periodWord}: `, `Tổng chi ${periodWord} ${wordMoney(ringTotal, vi)}: `) +
                  ranked.map((g) => `${catLabel(g.name)} ${Math.round((g.value / ringTotal) * 100)}%`).join(", ")
                }
              />
              <div className="ov-glist">
                {ranked.map((g) => (
                  <div key={g.key} className="gr" style={{ ["--rg-c" as string]: `var(--rg-${g.color})` }}>
                    <i />
                    <span className="nm">{catLabel(g.name)}</span>
                    <span className="a">{formatVND(g.value)}</span>
                    <span className="pc">{Math.round((g.value / ringTotal) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GlassCard>

        {/* Hoá đơn chờ duyệt */}
        {drafts.length > 0 && (
          <GlassCard className="fin-pend">
            <CardHead
              serif
              title={t(`${en(drafts.length, "receipt")} waiting, not in the ledger yet`, `${drafts.length} hoá đơn chờ duyệt, chưa vào sổ`)}
            />
            <div className="ov-list">
              {pendingTop.map((d) => {
                const Icon = d.categoryGroup ? groupIcon(d.categoryGroup) : Receipt;
                return (
                  <button key={d.id} type="button" className="ov-li" onClick={onReview}>
                    <span className={`c-tile lg ${d.categoryGroup ? tileOf(d.categoryGroup) : "c-tc5"}`}><Icon aria-hidden /></span>
                    <div className="g">
                      <div className="p">{d.supplier || t("Unknown merchant", "Chưa rõ nơi chi")}</div>
                      <div className="s">
                        {dm(d.date ?? d.createdAt)}
                        {d.categoryGroup ? ` · ${t("suggested", "gợi ý")} ${catLabel(d.categoryGroup)}` : ""}
                      </div>
                    </div>
                    <div className="r">{d.totalAmount ? formatVND(d.totalAmount) : t("No amount", "Chưa có số tiền")}</div>
                  </button>
                );
              })}
            </div>
            <div className="fin-psum">
              <span>
                {t("Not counted in this month's spending", "Chưa tính vào chi tháng này")}
                {draftBlank > 0 && ` · ${t(`${draftBlank} without an amount`, `${draftBlank} chưa đọc được số tiền`)}`}
              </span>
              <b>{formatVND(draftSum)}</b>
            </div>
            <button type="button" className="c-btn c-btn-primary fin-wide" onClick={onReview}>
              {t(`Review all ${drafts.length} receipts`, `Duyệt cả ${drafts.length} hoá đơn`)}
            </button>
          </GlassCard>
        )}

        {/* So với ngân sách */}
        <GlassCard className="fin-bud">
          <CardHead
            serif
            title={budgetTitle}
            wrap
            actions={
              <>
                <Segmented<"cost" | "revenue">
                  value={bmode}
                  onChange={setBmode}
                  label={t("Budget view", "Chế độ xem")}
                  options={[
                    { value: "cost", label: t("Cost", "Chi phí") },
                    { value: "revenue", label: t("Revenue", "Doanh thu") },
                  ]}
                />
                {/* Lối vào thẳng tab Ngân sách (đặt/sửa số từng nhóm) — chủ dự án 06/12 không tìm ra chỗ đặt lại ngân sách. */}
                {onNavigate && (
                  <button type="button" className="c-btn c-btn-secondary c-btn-sm" onClick={() => onNavigate("budget")}>
                    <Pencil size={14} aria-hidden />
                    {pHas ? t("Edit budget", "Sửa ngân sách") : t("Set budget", "Đặt ngân sách")}
                  </button>
                )}
              </>
            }
          />
          <p className="fin-subline">{budgetSub}</p>
          {pHas ? (
            <div className="c-psplit">
              <PetalChart
                rows={petals}
                mode={rev ? "revenue" : "cost"}
                ariaLabel={
                  (rev ? t("Received against target by group: ", "Đã thu so với mục tiêu theo nhóm: ") : t("Spent against budget by group: ", "Đã chi so với ngân sách theo nhóm: ")) +
                  petals.map((p) => `${catLabel(p.name)} ${Math.round(frac(p) * 100)}%`).join(", ")
                }
                label={(p) => catLabel(p.name)}
                money={short}
              />
              <div>
                {petals.map((p) => {
                  const st = statusOf(p);
                  const pc = Math.round(frac(p) * 100);
                  const Icon = p.key === OTHER_KEY ? LayoutGrid : groupIcon(p.name);
                  return (
                    <div key={p.key} className="c-bud-row">
                      <span className="c-tile lg ov-btile" style={{ background: `var(--rg-${p.color})`, color: `var(--ri-${p.color})` }}><Icon aria-hidden /></span>
                      <div>
                        <div className="c-bud-nm">{catLabel(p.name)}</div>
                        <div className="c-bud-am">{tr(p.spent)} / {tr(p.budget)} {t("m ₫", "tr ₫")}</div>
                      </div>
                      <div className="c-rg">
                        <ProgressRing
                          fraction={frac(p)}
                          pace={pace}
                          tone={st.tone}
                          ariaLabel={rev ? t(`${catLabel(p.name)}: ${pc}% of target`, `${catLabel(p.name)}: ${pc}% mục tiêu`) : t(`${catLabel(p.name)}: ${pc}% of budget`, `${catLabel(p.name)}: ${pc}% ngân sách`)}
                        />
                        <div>
                          <span className="pc">{pc}%</span>
                          <span className={`st ${st.cls}`}><i />{st.text}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <p className="c-pace-cap" style={{ marginTop: 4 }}>
                  {pace !== null && t(`The tick on each ring is the day pace (${el}/${dim}). `, `Vạch trên vòng là nhịp ngày ${el}/${dim}. `)}
                  {t("The pale petal is 100% of the budget.", "Cánh mờ là 100% ngân sách.")}
                  {rev && t(" Green means above target.", " Màu xanh là vượt mục tiêu.")}
                </p>
              </div>
            </div>
          ) : (
            <div className="c-psplit">
              {ghost.length > 1 ? (
                <PetalChart
                  rows={ghost}
                  empty
                  ariaLabel={(rev ? t("No income target yet. Income groups: ", "Chưa có mục tiêu thu. Các nhóm thu: ") : t("No budget yet. Groups this month: ", "Chưa có ngân sách. Các nhóm tháng này: ")) + ghost.map((p) => catLabel(p.name)).join(", ")}
                  label={(p) => catLabel(p.name)}
                  money={short}
                />
              ) : (
                <div />
              )}
              <div className="c-empty-box">
                <div className="ed">
                  {rev
                    ? t(
                        "Set a monthly income target per group in the Budget tab (switch it to Revenue). Each petal then fills as money comes in.",
                        "Đặt mục tiêu thu theo từng nhóm ở tab Ngân sách (chuyển sang Doanh thu). Khi tiền về, mỗi cánh hoa đậm dần. Các cánh ở đây chỉ là khung, chưa mang số nào."
                      )
                    : t(
                        "Once a month has a budget per group, each petal fills in as you spend. The petals here are only this month's spending groups, without numbers.",
                        "Khi tháng có ngân sách theo từng nhóm, mỗi cánh hoa sẽ đậm dần theo phần đã chi. Các cánh ở đây chỉ là những nhóm bạn đã chi trong tháng, chưa mang số nào."
                      )}
                </div>
                <Link href="/finance?tab=budget" className="c-btn c-btn-primary">
                  {rev ? t("Set income target", "Đặt mục tiêu thu") : t("Set a budget", "Đặt ngân sách")}
                </Link>
              </div>
            </div>
          )}
        </GlassCard>

        {/* Sổ giao dịch gần đây */}
        <GlassCard className="fin-ledger">
          <CardHead
            title={t("Recent transactions", "Sổ giao dịch")}
            actions={
              onNavigate && (
                <button type="button" className="c-btn c-btn-secondary c-btn-sm" onClick={() => onNavigate("history")}>
                  {t("See all", "Xem tất cả")}
                </button>
              )
            }
          />
          {txs.length === 0 ? (
            <p className="c-pace-cap">{t("Nothing to show yet.", "Chưa có khoản nào để hiện.")}</p>
          ) : (
            <ul className="ov-list">
              {txs.map((tx) => (
                <TxLine
                  key={tx.id}
                  title={tx.supplier === "Unknown" ? t("Unknown", "Chưa rõ") : tx.supplier}
                  type={tx.type}
                  amount={tx.amount}
                  group={tx.category}
                  meta={[dm(tx.date), catLabel(tx.category), tx.subGroup && label(tx.subGroup), acctName(tx.accountId)].filter(Boolean).join(" · ")}
                />
              ))}
            </ul>
          )}
        </GlassCard>

        {/* Tài sản ròng 12 tháng (đọc api/finance/networth; nút "Dựng lại từ dữ liệu" nằm ở đây) */}
        <NetWorthCard className="fin-nw" refreshKey={refreshKey} />
      </div>
      )}
    </>
  );
}
