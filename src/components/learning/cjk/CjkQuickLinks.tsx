"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, RotateCcw, Languages, Headphones, ArrowRight, ClipboardCheck, ListChecks, MonitorPlay } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { vocabPaths } from "./shared";

/**
 * Hàng "Truy cập nhanh" đầu trang một thứ tiếng Á Đông (kiểu trang chủ VocaPy):
 * bộ từ vựng, ôn tập hôm nay (kèm số từ tới hạn), ngữ pháp, luyện đề, video YouTube, chép chính tả.
 */
export default function CjkQuickLinks({ languageId, code }: { languageId: string; code: string }) {
  const { t } = useLanguage();
  const links = vocabPaths(languageId);
  const [stats, setStats] = useState<{ added: number; mastered: number; due: number; totalWords: number } | null>(null);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk?lang=${languageId}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setStats(d.stats))
      .catch(() => {});
    return () => c.abort();
  }, [languageId]);

  const items = [
    {
      href: links.home,
      icon: BookOpen,
      title: t("Word sets", "Bộ từ vựng"),
      sub: stats ? t(`${stats.totalWords.toLocaleString()} words by level & topic`, `${stats.totalWords.toLocaleString("vi-VN")} từ theo cấp và chủ đề`) : t("By exam level & topic", "Theo cấp thi và chủ đề"),
    },
    {
      href: links.review,
      icon: RotateCcw,
      title: t("Review", "Ôn tập"),
      sub: stats ? (stats.due ? t(`${stats.due} words due`, `${stats.due} từ tới hạn`) : t(`${stats.mastered} words known`, `Đã thuộc ${stats.mastered} từ`)) : "…",
    },
    {
      href: `/learning/languages/${languageId}/grammar`,
      icon: Languages,
      title: t("Grammar", "Ngữ pháp"),
      sub: code === "ja" ? "JLPT N5–N1" : code === "ko" ? "TOPIK 1–6" : "HSK 1–6",
    },
    {
      href: `/learning/languages/${languageId}/grammar-sets`,
      icon: ListChecks,
      title: t("Grammar practice", "Luyện ngữ pháp"),
      sub: t("Sets of 10 questions", "Bộ 10 câu, 4 dạng"),
    },
    {
      href: `/learning/languages/${languageId}/exam`,
      icon: ClipboardCheck,
      title: t("Practice tests", "Luyện đề"),
      sub: code === "ja" ? "JLPT N5–N1" : code === "ko" ? "TOPIK I · II" : code === "cmn-TW" ? "TOCFL" : "HSK 1–6",
    },
    {
      href: `/learning/languages/${languageId}/video`,
      icon: MonitorPlay,
      title: t("YouTube video", "Video YouTube"),
      sub: t("Dictation & shadowing", "Chép chính tả & nói nhại"),
    },
    ...(code !== "cmn" && code !== "ko"
      ? []
      : [{
          href: `/learning/languages/${languageId}/dictation`,
          icon: Headphones,
          title: t("Dictation", "Chép chính tả"),
          sub: t("Listen and type", "Nghe và gõ lại"),
        }]),
  ];

  return (
    <section aria-label={t("Quick access", "Truy cập nhanh")} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-4">
      {items.map(({ href, icon: Icon, title, sub }) => (
        <Link key={href} href={href} className="c-card p-5 flex items-center gap-4 hover:-translate-y-0.5 transition-transform">
          <span className="w-11 h-11 rounded-2xl bg-[var(--color-surface-2)] grid place-content-center flex-none">
            <Icon size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="c-h5 block">{title}</span>
            <span className="c-help block truncate">{sub}</span>
          </span>
          <ArrowRight size={16} className="flex-none text-[var(--color-text-faint)]" />
        </Link>
      ))}
    </section>
  );
}
