"use client";

import HistoryCalendar from "@/components/learning/HistoryCalendar";
import { useLanguage } from "@/lib/LanguageContext";

/** Ôn ngày nào, đúng bao nhiêu, ghi chú gì. */
export default function Page() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <h1 className="sr-only">{t("History", "Lịch sử")}</h1>
      <HistoryCalendar />
    </div>
  );
}
