"use client";

import { useState } from "react";
import { ListChecks } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import PageIntro from "@/components/PageIntro";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import type { LedgerRow } from "@/lib/explore";
import { useExplore, useMonthBudget } from "@/lib/useExplore";
import TransactionModal from "./TransactionModal";
import PendingReviewButton from "./PendingReviewButton";
import LoadFailed from "./LoadFailed";
import SpendTracks from "./SpendTracks";
import TodayAndWeek from "./TodayAndWeek";
import IncompleteDataModal from "./IncompleteDataModal";
import { SpendHero } from "./explore/heroes";
import { FixedCard, PaceCard, WeekdayCard } from "./explore/spendCards";
import Stage from "./explore/Stage";
import { useLook } from "./explore/look";
import type { BillDraft } from "./explore/useHousing";
import AcrossYears from "./explore/AcrossYears";
import More from "./explore/More";
import { useWords } from "./explore/words";

const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};

/**
 * Chi tiêu (duyệt 25/12/2026, demo `thiet-ke/finance-2027/`): tổng tháng và ngân sách ·
 * cộng dồn so tháng trước · khung Phân tích năm kiểu nhìn · thứ trong tuần · cố định và
 * linh hoạt · theo dõi từng nhóm chi · Ngày và Tuần · nhiều năm (thu gọn). Mọi con số tính từ `src/lib/explore.ts`.
 */
export default function ExpenseTab() {
  const { t } = useLanguage();
  const today = todayLocalIso();
  const [month, setMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const [adding, setAdding] = useState<{ date: string } | BillDraft | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const bump = () => setRefreshKey((k) => k + 1);

  const { book, failed } = useExplore(refreshKey);
  const budgets = useMonthBudget("expense", month, refreshKey);
  const rows = book?.rows ?? NO_ROWS;
  const accounts = book?.accounts ?? NO_ACCOUNTS;
  const words = useWords(accounts);
  const look = useLook(rows, "out", accounts, words.vi);

  const isCurrent = month === today.slice(0, 7);
  const spent = rows.filter((r) => (r.kind === "expense" || r.kind === "refund") && r.date.startsWith(month));
  // Tháng cũ thì khối Ngày mở ở ngày cuối có chi: xem tháng 6 mà hiện "hôm nay" là vô nghĩa.
  const focusDate = isCurrent ? today : spent.reduce<string | null>((a, r) => (!a || r.date > a ? r.date : a), null);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro
        title={t("Expense", "Chi tiêu")}
        aside={
          <>
            <CustomMonthPicker value={month} onChange={setMonth} />
            <PendingReviewButton refreshKey={refreshKey} onProcessed={bump} />
          </>
        }
      />
      <TransactionModal isOpen={adding !== null} onClose={() => setAdding(null)} onSuccess={bump} initialData={adding} />
      <IncompleteDataModal isOpen={incomplete} onClose={() => setIncomplete(false)} onSaved={bump} />

      {failed ? (
        <LoadFailed what={t("spending", "chi tiêu")} onRetry={bump} />
      ) : !book ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : (
        <>
          <div className="fs-grid">
            <SpendHero rows={rows} month={month} today={today} words={words} budgets={budgets} />
            <PaceCard rows={rows} month={month} today={today} words={words} />
            <Stage
              side="out" book={book} month={month} today={today} words={words} onMonth={setMonth}
              action={
                <button type="button" onClick={() => setIncomplete(true)} className="c-btn c-btn-secondary c-btn-sm min-h-11">
                  <ListChecks size={14} aria-hidden /> {t("Fill in sub-categories", "Bổ sung danh mục con")}
                </button>
              }
            />
            <WeekdayCard rows={rows} month={month} today={today} words={words} />
            <FixedCard rows={rows} month={month} words={words} look={look} />
          </div>
          <SpendTracks rows={rows} month={month} today={today} words={words} look={look} refreshKey={refreshKey} onRetry={bump} onAdd={setAdding} />
          <TodayAndWeek brief date={focusDate} isCurrent={isCurrent} refreshKey={refreshKey} onAdd={(date) => setAdding({ date })} />
          <More title={t("Across the years", "Nhìn qua nhiều năm")} note={t("Total per year, which months and which days cost most", "Tổng từng năm, tháng nào và ngày nào hay tốn")}>
            <AcrossYears side="out" rows={rows} month={month} today={today} words={words} />
          </More>
        </>
      )}
    </div>
  );
}
