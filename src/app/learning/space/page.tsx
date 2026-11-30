"use client";

import StudySpaceSettings from "@/components/learning/StudySpaceSettings";
import { useLanguage } from "@/lib/LanguageContext";

/** Nền, hiệu ứng và cách học. */
export default function Page() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <h1 className="sr-only">{t("Study space", "Không gian học")}</h1>
      <StudySpaceSettings />
    </div>
  );
}
