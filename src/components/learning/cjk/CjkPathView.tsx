"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Check } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import { vocabPaths, CJK_FONT } from "./shared";

interface SetRow {
  index: number; size: number; preview: string[];
  deckId: string | null; added: number; learned: number; mastered: number; due: number;
}
interface PathData {
  path: { id: string; title: string; group: string; level: string };
  sets: SetRow[];
}

/** Một lộ trình (HSK 1, JLPT N5, chủ đề "Ăn uống"…): danh sách bộ ~30 từ. */
export default function CjkPathView({ languageId, pathId }: { languageId: string; pathId: string }) {
  const { t } = useLanguage();
  const [data, setData] = useState<PathData | null>(null);
  const [error, setError] = useState(false);
  const links = vocabPaths(languageId);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk?lang=${languageId}&path=${encodeURIComponent(pathId)}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch((e) => e?.name !== "AbortError" && setError(true));
    return () => c.abort();
  }, [languageId, pathId]);

  if (error) return <p className="c-alert c-alert-error">{t("Path not found.", "Không tìm thấy lộ trình.")}</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const total = data.sets.reduce((n, s) => n + s.size, 0);
  const known = data.sets.reduce((n, s) => n + s.mastered, 0);
  const next = data.sets.find((s) => !s.deckId);

  return (
    <div className="space-y-6">
      <Crumbs
        items={[
          { label: t("Skills", "Bảng kỹ năng"), href: `/learning/languages/${languageId}` },
          { label: t("Vocabulary", "Từ vựng"), href: links.home },
          { label: data.path.title },
        ]}
      />
      <div>
        <p className="c-kicker">{data.path.group}</p>
        <h1 className="c-h1">{data.path.title}</h1>
        <p className="c-card-body mt-2">
          {t(`${data.sets.length} sets · ${total} words · ${known} known`, `${data.sets.length} bộ · ${total.toLocaleString("vi-VN")} từ · đã thuộc ${known}`)}
        </p>
        {next && (
          <Link href={links.set(data.path.id, next.index)} className="c-btn c-btn-primary mt-4">
            {t(`Start set ${next.index + 1}`, `Học bộ ${next.index + 1}`)}
          </Link>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.sets.map((s) => {
          const pct = s.size ? Math.round((s.mastered / s.size) * 100) : 0;
          return (
            <Link key={s.index} href={links.set(data.path.id, s.index)} className="c-card p-5 space-y-3 hover:-translate-y-0.5 transition-transform">
              <div className="flex items-center justify-between">
                <h2 className="c-h5">{t(`Set ${s.index + 1}`, `Bộ ${s.index + 1}`)}</h2>
                {s.deckId ? (
                  pct === 100 ? (
                    <span className="c-chip c-chip-success"><Check size={12} /> {t("Done", "Xong")}</span>
                  ) : s.due > 0 ? (
                    <span className="c-chip c-chip-warning">{t(`${s.due} due`, `${s.due} cần ôn`)}</span>
                  ) : (
                    <span className="c-chip c-chip-outline">{t("Added", "Đã thêm")}</span>
                  )
                ) : (
                  <span className="c-help">{s.size} {t("words", "từ")}</span>
                )}
              </div>
              <p className="text-lg truncate text-[var(--color-text-muted)]" style={CJK_FONT}>{s.preview.join(" · ")}</p>
              {s.deckId && (
                <div className="space-y-1">
                  <div className="c-progress"><span style={{ width: `${pct}%` }} /></div>
                  <p className="c-help">{t(`${s.mastered}/${s.size} known`, `Thuộc ${s.mastered}/${s.size}`)}</p>
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
