"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CalendarX, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { setDensity, useDensity, type Density } from "@/lib/useDensity";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { useExplore } from "@/lib/useExplore";
import type { LedgerRow } from "@/lib/explore";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import { Segmented } from "@/components/charts/GlassCard";
import TransactionModal from "./TransactionModal";
import ReviewQueueModal from "./ReviewQueueModal";
import IncompleteDataModal from "./IncompleteDataModal";
import LoadFailed from "./LoadFailed";
import TodayAndWeek from "./TodayAndWeek";
import FinanceBrief from "./FinanceBrief";
import OverviewFull, { type Gaps, type OverviewData } from "./OverviewFull";
import { KeptHero } from "./explore/heroes";
import River from "./explore/River";
import { SixMonths } from "./explore/incomeCards";
import { BudgetPetals, DraftsCard, RecentCard, useDrafts } from "./explore/overviewCards";
import TwelveMonths from "./explore/TwelveMonths";
import { useLook } from "./explore/look";
import { useWords } from "./explore/words";

const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};

/**
 * Tài chính › Tổng quan (duyệt 25/12/2026, demo `thiet-ke/finance-2027/`): giữ lại bao
 * nhiêu · dòng tiền · 6 tháng · hoá đơn chờ · cánh hoa ngân sách · việc cần xem · tài sản
 * ròng. Gọn thêm giao dịch gần nhất; Đầy đủ thêm Ngày, Tuần và `OverviewFull`.
 * Phân tích đa chiều nằm ở hai tab Thu nhập và Chi tiêu.
 *
 * Hai nguồn số liệu, cố ý tách:
 *  - `useExplore`: sổ rút gọn, tải một lần. Nửa trên tính từ đó nên đổi tháng là đổi ngay.
 *  - `/api/finance/dashboard`: ngân sách, ngày chưa ghi, lịch nợ của MỘT tháng. Nửa dưới
 *    chờ nó; nó hỏng thì chỉ nửa dưới báo hỏng.
 */
export default function DashboardTab({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { t } = useLanguage();
  const density = useDensity();
  const brief = density === "brief";
  const today = todayLocalIso();
  const [month, setMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((k) => k + 1);

  const [adding, setAdding] = useState<{ date?: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [incomplete, setIncomplete] = useState(false);

  const { book, failed } = useExplore(refreshKey);
  const rows = book?.rows ?? NO_ROWS;
  const accounts = book?.accounts ?? NO_ACCOUNTS;
  const words = useWords(accounts);
  const lookIn = useLook(rows, "in", accounts, words.vi);
  const lookOut = useLook(rows, "out", accounts, words.vi);
  const drafts = useDrafts(refreshKey);
  const [flow, setFlow] = useState<"out" | "in">("out");

  // Ghi thêm một khoản thì tải NGẦM, số cũ vẫn hiện; đổi tháng thì số tháng cũ bị bỏ.
  const [res, setRes] = useState<{ month: string; data: OverviewData | null } | null>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/finance/dashboard?month=${month}&today=${todayLocalIso()}`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setRes({ month, data: j?.success ? (j.data as OverviewData) : null }))
      .catch(() => { if (!c.signal.aborted) setRes({ month, data: null }); });
    return () => c.abort();
  }, [month, refreshKey]);
  const dash = res?.month === month ? res.data : undefined; // undefined = đang tải, null = hỏng

  // Số liệu "còn thiếu gì" tính trên TOÀN BỘ sổ, không theo tháng đang xem.
  const [gaps, setGaps] = useState<Gaps>({ missingSubGroup: 0, unknownPayment: 0, pendingDrafts: 0 });
  const [gapsFailed, setGapsFailed] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/incomplete", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.success) throw new Error("incomplete");
        setGaps(j.data.counts);
        setGapsFailed(false);
      })
      // Phải nói ra: không đọc được số bản nháp khác với không có bản nháp.
      .catch(() => { if (!c.signal.aborted) setGapsFailed(true); });
    return () => c.abort();
  }, [refreshKey]);

  const isCurrent = month === today.slice(0, 7);
  const tag = words.monthYear(month);
  const recorded = dash?.daysWithData ?? [];

  // Ngày đang soi: hôm nay nếu xem tháng này; tháng cũ thì ngày cuối có ghi sổ, vì mở
  // tháng 6 mà hiện "hôm nay" là vô nghĩa. Lấy từ sổ rút gọn để không chờ dashboard.
  const lastInBook = rows.reduce<string | null>((a, r) => (r.date.startsWith(month) && (!a || r.date > a) ? r.date : a), null);
  const focusDate = isCurrent ? today : lastInBook;

  // Ngày chưa ghi sổ. Tháng đang chạy chỉ tính tới hôm nay: đếm ngày chưa tới là trách vô lý.
  const daysToCheck = dash ? (isCurrent ? dash.elapsedDays : dash.daysInMonth) : 0;
  const blankDays = Array.from({ length: daysToCheck }, (_, i) => i + 1).filter((d) => !recorded.includes(d));
  const pace = dash && isCurrent && dash.elapsedDays < dash.daysInMonth ? dash.elapsedDays / dash.daysInMonth : null;

  const addOn = (date: string) => setAdding({ date });

  const empty = (
    <div className="c-glass c-gcard fs-w12 items-center gap-4 text-center">
      <CalendarX size={26} className="text-[var(--color-text-faint)]" aria-hidden />
      <div>
        <p className="c-h4 text-[var(--color-text)]">{t(`Nothing recorded in ${tag}`, `Tháng ${tag} chưa có giao dịch nào`)}</p>
        <p className="text-sm text-[var(--color-text-muted)] mt-1">
          {t("Add an entry or scan a receipt with the + button.", "Ghi một khoản hoặc quét hoá đơn bằng nút dấu cộng.")}
        </p>
      </div>
      {dash?.latestMonthWithData && dash.latestMonthWithData !== month && (
        <button type="button" onClick={() => setMonth(dash.latestMonthWithData!)} className="c-btn c-btn-secondary min-h-11">
          {t("Go to", "Xem tháng")} {words.monthYear(dash.latestMonthWithData)}
        </button>
      )}
    </div>
  );

  const go = (tab: string, name: string) => onNavigate && (
    <button type="button" onClick={() => onNavigate(tab)} className="c-btn c-btn-secondary c-btn-sm min-h-11">{name}</button>
  );
  const allEntries = go("history", t("All transactions", "Toàn bộ giao dịch"));

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <TransactionModal isOpen={adding !== null} onClose={() => setAdding(null)} onSuccess={bump} defaultType="Expense" initialData={adding} />
      <ReviewQueueModal isOpen={reviewing} onClose={() => { setReviewing(false); bump(); }} />
      <IncompleteDataModal isOpen={incomplete} onClose={() => setIncomplete(false)} onSaved={bump} />

      <div className="fin-pghd">
        <CustomMonthPicker value={month} onChange={setMonth} />
        <div className="fin-dens">
          <Segmented<Density>
            value={density}
            onChange={setDensity}
            label={t("How much to show", "Xem ít hay nhiều")}
            options={[{ value: "brief", label: t("Brief", "Gọn") }, { value: "full", label: t("Full", "Đầy đủ") }]}
          />
        </div>
      </div>

      {failed ? (
        <LoadFailed what={t("income and spending", "thu chi")} onRetry={bump} />
      ) : !book ? (
        <p className="flex justify-center items-center gap-3 h-64 text-sm text-[var(--color-text-muted)]" role="status">
          <RefreshCw size={18} className="animate-spin" aria-hidden />
          {t("Loading data...", "Đang tải dữ liệu...")}
        </p>
      ) : (
        <>
          <div className="fs-grid">
            {lastInBook ? (
              <>
                <KeptHero rows={rows} month={month} today={today} words={words} />
                <River
                  rows={rows} month={month} today={today} words={words} lookIn={lookIn} lookOut={lookOut}
                  actions={<>{go("expense", t("Analyse spending", "Phân tích chi tiêu"))}{go("income", t("Analyse income", "Phân tích thu nhập"))}</>}
                />
              </>
            ) : empty}
            <SixMonths
              side={flow} rows={rows} month={month} today={today} onMonth={setMonth} words={words} className={drafts.length ? "fs-w7" : "fs-w12"}
              head={<Segmented<"out" | "in"> value={flow} onChange={setFlow} label={t("Spending or income", "Chi hay thu")} options={[{ value: "out", label: t("Spending", "Chi") }, { value: "in", label: t("Income", "Thu") }]} />}
              foot={<TwelveMonths rows={rows} month={month} today={today} words={words} />}
            />
            {drafts.length > 0 && <DraftsCard drafts={drafts} words={words} look={lookOut} onReview={() => setReviewing(true)} />}
            {dash && <BudgetPetals rows={dash.budgetVsActual} pace={pace} month={month} words={words} look={lookOut} onOpen={onNavigate && (() => onNavigate("budget"))} />}
          </div>
        </>
      )}

      {dash === null ? (
        <LoadFailed what={t("budgets and things to look at", "ngân sách và việc cần xem")} onRetry={bump} />
      ) : dash === undefined ? (
        book && <p className="text-sm text-[var(--color-text-faint)]" role="status">{t("Loading budgets…", "Đang tải ngân sách…")}</p>
      ) : (
        <>
          <FinanceBrief
            month={month}
            isCurrentMonth={isCurrent}
            budgets={dash.budgetVsActual}
            pace={pace}
            daysLeft={dash.daysInMonth - dash.elapsedDays}
            debtRatio={dash.debtServiceRatio}
            drafts={gaps.pendingDrafts}
            gapsFailed={gapsFailed}
            onRetry={bump}
            blankDays={blankDays}
            missingSubGroup={gaps.missingSubGroup}
            refreshKey={refreshKey}
            onNavigate={onNavigate}
            onReview={() => setReviewing(true)}
            onIncomplete={() => setIncomplete(true)}
            onAdd={addOn}
          />
          {book && (brief
            ? <div className="fs-grid"><RecentCard rows={rows} month={month} words={words} lookIn={lookIn} lookOut={lookOut} action={allEntries} /></div>
            : focusDate && <TodayAndWeek date={focusDate} isCurrent={isCurrent} refreshKey={refreshKey} onAdd={addOn} weekActions={allEntries} />
          )}
          {brief && (
            <div className="fin-more">
              <button type="button" className="c-btn c-btn-secondary min-h-11" onClick={() => setDensity("full")}>
                {t("Open the full view", "Mở bản đầy đủ")}
                <ArrowRight size={16} aria-hidden />
              </button>
              <p className="fin-note">{t("Day and week, 12 months of net worth, debt ratios, missing data", "Từng ngày và tuần, tài sản ròng 12 tháng, tỷ lệ nợ, dữ liệu còn thiếu")}</p>
            </div>
          )}
          {!brief && (
            <OverviewFull
              data={dash}
              month={month}
              isCurrentMonth={isCurrent}
              refreshKey={refreshKey}
              gaps={gaps}
              blankDays={blankDays}
              daysToCheck={daysToCheck}
              onNavigate={onNavigate}
              onIncomplete={() => setIncomplete(true)}
            />
          )}
        </>
      )}
    </div>
  );
}
