"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

export interface LanguageRow {
  id: string;
  code: string;
  name: string;
}

/** Khung chung các màn ngữ pháp: đọc thứ tiếng theo id, nút quay lại, tiêu đề (tuỳ chọn). */
export default function GrammarShell({
  languageId,
  back,
  title,
  children,
}: {
  languageId: string;
  back: { href: string; label: string };
  title?: (lang: LanguageRow) => string;
  children: (lang: LanguageRow) => React.ReactNode;
}) {
  const { t } = useLanguage();
  const [lang, setLang] = useState<LanguageRow | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/languages", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        setLang((json?.languages ?? []).find((l: LanguageRow) => l.id === languageId) ?? null);
      })
      .catch(() => {})
      .finally(() => !controller.signal.aborted && setLoaded(true));
    return () => controller.abort();
  }, [languageId]);

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <Link href={back.href} className="c-btn c-btn-tertiary c-btn-sm -ml-3">
        <ArrowLeft size={16} />
        {back.label}
      </Link>
      {lang && title && <h1 className="c-h1">{title(lang)}</h1>}
      {!loaded ? (
        <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" /> {t("Loading…", "Đang tải…")}</div>
      ) : !lang ? (
        <p className="c-help">{t("Language not found.", "Không tìm thấy thứ tiếng này.")}</p>
      ) : (
        children(lang)
      )}
    </div>
  );
}

export const decodeParam = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
