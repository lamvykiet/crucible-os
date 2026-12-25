"use client";

import { useState } from "react";
import { ArrowDownLeft, CalendarX } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import PageIntro from "@/components/PageIntro";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { firstMonth } from "@/lib/explore";
import { useExplore, useMonthBudget } from "@/lib/useExplore";
import TransactionModal from "./TransactionModal";
import PendingReviewButton from "./PendingReviewButton";
import LoadFailed from "./LoadFailed";
import IncomeCareer from "./IncomeCareer";
import SideSummary from "./explore/SideSummary";
import ExplorePanel from "./explore/ExplorePanel";
import AcrossYears from "./explore/AcrossYears";
import More from "./explore/More";
import { useWords } from "./explore/words";

/**
 * Thu nhập: cùng khung với Chi tiêu (tổng tháng + mục tiêu · 12 tháng · bảng Phân tích ·
 * các khoản đang xem), rồi hai mục thu gọn cần cả lịch sử: nơi đã làm, và nhiều năm.
 * Bố cục duyệt 25/12/2026, demo ở `thiet-ke/finance-thu-chi/`.
 */
export default function IncomeTab() {
  const { t } = useLanguage();
  const today = todayLocalIso();
  const [month, setMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const bump = () => setRefreshKey((k) => k + 1);

  const { book, failed } = useExplore(refreshKey);
  const budgets = useMonthBudget("income", month, refreshKey);
  const words = useWords(book?.accounts ?? {});

  const start = book ? firstMonth(book.rows, "in") : null;
  // Câu đầu trang nói CẢ NĂM tới tháng đang xem; tổng tháng đã nằm ở thẻ ngay dưới.
  const year = month.slice(0, 4);
  const inYear = (book?.rows ?? []).filter((r) => r.kind === "income" && r.date.slice(0, 4) === year && r.date.slice(0, 7) <= month);
  const yearSum = inYear.reduce((a, r) => a + r.amount, 0);
  const from = start && start > `${year}-01` ? Number(start.slice(5, 7)) : 1;
  const perMonth = yearSum / Math.max(1, Number(month.slice(5, 7)) - from + 1);
  const lede = yearSum > 0
    ? t(`${year} up to ${words.month(month)}: ${words.money(yearSum)}, about ${words.money(perMonth)} a month.`, `Năm ${year} tới ${words.month(month)} thu ${words.money(yearSum)}, bình quân ${words.money(perMonth)} mỗi tháng.`)
    : undefined;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro
        title={t("Income", "Thu nhập")}
        lede={lede}
        aside={
          <>
            <CustomMonthPicker value={month} onChange={setMonth} />
            <PendingReviewButton refreshKey={refreshKey} onProcessed={bump} />
          </>
        }
      />
      <TransactionModal isOpen={adding} onClose={() => setAdding(false)} onSuccess={bump} defaultType="Income" />

      {failed ? (
        <LoadFailed what={t("income", "thu nhập")} onRetry={bump} />
      ) : !book ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : !start ? (
        <div className="c-glass c-gcard items-center gap-2 text-center">
          <CalendarX size={24} className="text-[var(--color-text-faint)]" aria-hidden />
          <h3 className="c-h5 text-[var(--color-text)]">{t("No income recorded yet", "Chưa ghi khoản thu nhập nào")}</h3>
          <p className="text-sm text-[var(--color-text-muted)] max-w-xl">
            {t("Record a salary or any other income to see where the money comes from and how it changes over time.", "Ghi một khoản lương hoặc khoản thu bất kỳ để thấy tiền về từ đâu và thay đổi ra sao theo thời gian.")}
          </p>
          <button type="button" onClick={() => setAdding(true)} className="mt-3 c-btn c-btn-primary">
            <ArrowDownLeft size={16} aria-hidden /> {t("Add Income", "Thêm thu nhập")}
          </button>
        </div>
      ) : (
        <>
          <SideSummary side="in" rows={book.rows} month={month} today={today} onMonth={setMonth} budgets={budgets} words={words} />
          <ExplorePanel side="in" book={book} month={month} today={today} words={words} budgets={null} transactions />
          <More title={t("Workplaces and pay at each", "Nơi làm việc và lương qua từng nơi")} note={t("The whole history, not the selected month", "Toàn bộ lịch sử, không phụ thuộc tháng đang chọn")}>
            <IncomeCareer refreshKey={refreshKey} />
          </More>
          <More title={t("Across the years", "Nhìn qua nhiều năm")} note={t("Total per year, which months usually pay best", "Tổng từng năm, tháng nào thường thu cao")}>
            <AcrossYears side="in" rows={book.rows} month={month} today={today} words={words} />
          </More>
        </>
      )}
    </div>
  );
}
