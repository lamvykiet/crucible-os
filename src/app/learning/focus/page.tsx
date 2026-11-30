"use client";

import Pomodoro from "@/components/learning/Pomodoro";
import { useLanguage } from "@/lib/LanguageContext";

/** Đồng hồ tập trung và giấy nhớ. */
export default function Page() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <h1 className="sr-only">{t("Focus", "Tập trung")}</h1>
      <Pomodoro />
    </div>
  );
}
