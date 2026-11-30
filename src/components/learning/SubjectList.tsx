"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Folder, Languages as LanguagesIcon } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { useLanguage } from "@/lib/LanguageContext";

interface LangRow { id: string; code: string; name: string; itemCount: number; deckCount: number }
interface Domain { id: string; name: string; documentCount: number }
export interface EnglishSummary {
  id: string;
  /** null = chưa thiết lập lộ trình. */
  path: { level: string; percent: number; lessonsDone: number; lessonsTotal: number } | null;
}

/**
 * Danh sách môn của trang Học tập (demo `#lsub`): mỗi thứ tiếng một dòng (Tiếng Anh có
 * vòng % lộ trình và dẫn vào khu ngôn ngữ), rồi các môn là thư mục Drive. Số liệu thật:
 * `GET /api/learning/languages`, `GET /api/learning/domains`; vòng % của Tiếng Anh do
 * trang cha truyền (`/api/learning/path`).
 */
export default function SubjectList({ english }: { english: EnglishSummary | null }) {
  const { t } = useLanguage();
  const [langs, setLangs] = useState<LangRow[] | null>(null);
  const [domains, setDomains] = useState<Domain[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/languages", { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => { if (!controller.signal.aborted && j?.success) setLangs(j.languages); })
      .catch(() => {});
    fetch("/api/learning/domains", { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => { if (!controller.signal.aborted && j?.success) setDomains(j.domains); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const isLangFolder = (n: string) => ["language", "languages", "ngôn ngữ", "ngon ngu"].includes(n.trim().toLowerCase());
  const folders = domains.filter((d) => !isLangFolder(d.name));

  const title = english?.path
    ? t(
        `English: ${english.path.lessonsTotal - english.path.lessonsDone} lessons left to finish ${english.path.level}`,
        `Tiếng Anh còn ${english.path.lessonsTotal - english.path.lessonsDone} bài là xong cấp ${english.path.level}`
      )
    : english
      ? t("English has no path yet — pick a level to begin", "Tiếng Anh chưa có lộ trình, chọn cấp để bắt đầu")
      : t("What you are studying", "Các môn bạn đang học");

  return (
    <GlassCard>
      <h3 className="c-serif lh-h">{title}</h3>
      {langs === null ? (
        <p className="lh-sub">{t("Loading…", "Đang tải…")}</p>
      ) : langs.length === 0 && folders.length === 0 ? (
        <p className="lh-empty">
          {t("No subject yet. Add a language, or a folder in your Knowledge Drive.", "Chưa có môn nào. Thêm một thứ tiếng, hoặc một thư mục trong Drive tài liệu.")}
        </p>
      ) : (
        <div className="lh-rows">
          {langs.map((l) => {
            const isEn = english?.id === l.id;
            return (
              <Link key={l.id} href={`/learning/languages/${l.id}`} className="lh-row">
                <span className="c-tile c-tc2"><LanguagesIcon aria-hidden /></span>
                <div className="g">
                  <div className="p">{l.name}</div>
                  <div className="s">
                    {isEn && english.path
                      ? t(`Level ${english.path.level} · lessons ${english.path.lessonsDone}/${english.path.lessonsTotal}`, `Cấp ${english.path.level} · bài ${english.path.lessonsDone}/${english.path.lessonsTotal}`)
                      : t(`${l.itemCount} words · ${l.deckCount} decks`, `${l.itemCount} từ · ${l.deckCount} bộ thẻ`)}
                  </div>
                </div>
                {isEn && english.path ? (
                  <span className="lh-ring" style={{ ["--p" as string]: english.path.percent, ["--c" as string]: "var(--rg-2)" }} data-v={english.path.percent} role="img" aria-label={t(`${english.path.percent}% of ${english.path.level}`, `${english.path.percent}% cấp ${english.path.level}`)} />
                ) : (
                  <ChevronRight aria-hidden style={{ width: 18, height: 18, color: "var(--label3)", flex: "none" }} />
                )}
              </Link>
            );
          })}
          {folders.map((d) => (
            <Link key={d.id} href={`/learning/subject/${d.id}`} className="lh-row">
              <span className="c-tile c-tc5"><Folder aria-hidden /></span>
              <div className="g">
                <div className="p">{d.name}</div>
                <div className="s">{t(`${d.documentCount} documents`, `${d.documentCount} tài liệu`)}</div>
              </div>
              <ChevronRight aria-hidden style={{ width: 18, height: 18, color: "var(--label3)", flex: "none" }} />
            </Link>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
