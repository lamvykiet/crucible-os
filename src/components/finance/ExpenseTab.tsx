"use client";

import { useState } from "react";
import { ListChecks } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import PageIntro from "@/components/PageIntro";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { cutOf, monthFigures } from "@/lib/explore";
import { useExplore, useMonthBudget } from "@/lib/useExplore";
import TransactionModal from "./TransactionModal";
import PendingReviewButton from "./PendingReviewButton";
import LoadFailed from "./LoadFailed";
import TodayAndWeek from "./TodayAndWeek";
import IncompleteDataModal from "./IncompleteDataModal";
import SideSummary from "./explore/SideSummary";
import ExplorePanel from "./explore/ExplorePanel";
import AcrossYears from "./explore/AcrossYears";
import More from "./explore/More";
import { useWords } from "./explore/words";

/**
 * Chi tiêu: Ngày và Tuần · tổng tháng + ngân sách · 12 tháng · bảng Phân tích · các
 * khoản làm nên con số đang xem · nhiều năm (thu gọn). Bố cục duyệt 25/12/2026, demo
 * ở `thiet-ke/finance-thu-chi/`. Mọi con số tính từ một sổ, xem `src/lib/explore.ts`.
 */
export default function ExpenseTab() {
  const { t } = useLanguage();
  const today = todayLocalIso();
  const [month, setMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const [adding, setAdding] = useState<{ date: string } | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const bump = () => setRefreshKey((k) => k + 1);

  const { book, failed } = useExplore(refreshKey);
  const budgets = useMonthBudget("expense", month, refreshKey);
  const words = useWords(book?.accounts ?? {});

  const isCurrent = month === today.slice(0, 7);
  const spent = (book?.rows ?? []).filter((r) => (r.kind === "expense" || r.kind === "refund") && r.date.startsWith(month));
  // Tháng cũ thì khối Ngày mở ở ngày cuối có chi: xem tháng 6 mà hiện "hôm nay" là vô nghĩa.
  const focusDate = isCurrent ? today : spent.reduce<string | null>((a, r) => (!a || r.date > a ? r.date : a), null);

  // Câu đầu trang chỉ nói NHỊP; tổng tháng đã nằm ở thẻ ngay dưới.
  const cut = cutOf(month, today);
  const total = book ? monthFigures(book.rows, month).spend : 0;
  const entries = new Set(spent.map((r) => r.id)).size;
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const perDay = total / (cut ?? days);
  const lede = !book || total <= 0
    ? undefined
    : cut === null
      ? t(`${words.money(perDay)} a day on average.`, `Trung bình ${words.money(perDay)} mỗi ngày.`)
      : entries < 5
        ? t(`Only ${entries} entries so far, too few to forecast the month.`, `Mới ghi ${entries} khoản, chưa đủ để dự báo cả tháng.`)
        : t(`${words.money(perDay)} a day, on pace for ${words.money(perDay * days)} by month end.`, `Trung bình ${words.money(perDay)} mỗi ngày, đà này cuối tháng khoảng ${words.money(perDay * days)}.`);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro
        title={t("Expense", "Chi tiêu")}
        lede={lede}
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
          <TodayAndWeek brief date={focusDate} isCurrent={isCurrent} refreshKey={refreshKey} onAdd={(date) => setAdding({ date })} />
          <SideSummary side="out" rows={book.rows} month={month} today={today} onMonth={setMonth} budgets={budgets} words={words} />
          <ExplorePanel
            side="out" book={book} month={month} today={today} words={words} budgets={budgets} transactions
            action={
              <button type="button" onClick={() => setIncomplete(true)} className="c-btn c-btn-secondary c-btn-sm min-h-11">
                <ListChecks size={14} aria-hidden /> {t("Fill in sub-categories", "Bổ sung danh mục con")}
              </button>
            }
          />
          <More title={t("Across the years", "Nhìn qua nhiều năm")} note={t("Total per year, which months and which days cost most", "Tổng từng năm, tháng nào và ngày nào hay tốn")}>
            <AcrossYears side="out" rows={book.rows} month={month} today={today} words={words} />
          </More>
        </>
      )}
    </div>
  );
}
