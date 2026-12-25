"use client";

import { useEffect, useState } from "react";
import { CalendarX, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { setDensity, useDensity, type Density } from "@/lib/useDensity";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { useExplore } from "@/lib/useExplore";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import { Segmented } from "@/components/charts/GlassCard";
import TransactionModal from "./TransactionModal";
import ReviewQueueModal from "./ReviewQueueModal";
import IncompleteDataModal from "./IncompleteDataModal";
import LoadFailed from "./LoadFailed";
import TodayAndWeek from "./TodayAndWeek";
import FinanceBrief from "./FinanceBrief";
import OverviewFull, { type Gaps, type OverviewData } from "./OverviewFull";
import MoneyEquation, { InOutYear } from "./explore/MoneyEquation";
import ExplorePanel from "./explore/ExplorePanel";
import { useWords } from "./explore/words";

/**
 * Tài chính › Tổng quan (bố cục duyệt 25/12/2026, demo ở `thiet-ke/finance-thu-chi/`):
 * Thu − Chi tiêu − Trả gốc = Còn lại · Hôm nay và Tuần này · 12 tháng · bảng Phân tích ·
 * Việc cần xem, Tài sản ròng, Ngân sách. Chế độ Đầy đủ thêm `OverviewFull` ở cuối.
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
  const words = useWords(book?.accounts ?? {});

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
  const lastInBook = (book?.rows ?? []).reduce<string | null>((a, r) => (r.date.startsWith(month) && (!a || r.date > a) ? r.date : a), null);
  const focusDate = isCurrent ? today : lastInBook;

  // Ngày chưa ghi sổ. Tháng đang chạy chỉ tính tới hôm nay: đếm ngày chưa tới là trách vô lý.
  const daysToCheck = dash ? (isCurrent ? dash.elapsedDays : dash.daysInMonth) : 0;
  const blankDays = Array.from({ length: daysToCheck }, (_, i) => i + 1).filter((d) => !recorded.includes(d));
  const pace = dash && isCurrent && dash.elapsedDays < dash.daysInMonth ? dash.elapsedDays / dash.daysInMonth : null;

  const budgets = dash ? dash.budgetVsActual.filter((b) => b.budget > 0) : dash;
  const addOn = (date: string) => setAdding({ date });

  const empty = (
    <div className="c-glass c-gcard flex flex-col items-center gap-4 text-center">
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
          <MoneyEquation rows={book.rows} month={month} today={today} words={words} />
          {/* `empty` chỉ hiện ở tháng cũ không có khoản nào; tháng này luôn có thẻ Hôm nay. */}
          <TodayAndWeek
            brief={brief}
            date={focusDate}
            isCurrent={isCurrent}
            refreshKey={refreshKey}
            onAdd={addOn}
            weekActions={onNavigate && (
              <button type="button" onClick={() => onNavigate("history")} className="c-btn c-btn-secondary c-btn-sm min-h-11 md:min-h-9">
                {t("All transactions", "Toàn bộ giao dịch")}
              </button>
            )}
            empty={empty}
          />
          <InOutYear rows={book.rows} month={month} today={today} onMonth={setMonth} words={words} />
          <ExplorePanel book={book} month={month} today={today} words={words} budgets={budgets} transactions={!brief} />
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
            pace={pace}
            budgets={dash.budgetVsActual}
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
            onFull={brief ? () => setDensity("full") : undefined}
          />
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
              onReview={() => setReviewing(true)}
              onIncomplete={() => setIncomplete(true)}
            />
          )}
        </>
      )}
    </div>
  );
}
