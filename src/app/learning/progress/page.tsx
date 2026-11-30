"use client";

import ProgressBoard from "@/components/learning/ProgressBoard";
import { useLanguage } from "@/lib/LanguageContext";

export default function Page() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <h1 className="sr-only">{t("Progress", "Tiến độ")}</h1>
      <ProgressBoard />
    </div>
  );
}
