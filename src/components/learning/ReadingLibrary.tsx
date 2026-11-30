"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { ReadingSource } from "@/lib/readingSources";

interface LibraryArticle {
  title: string;
  url: string;
  published: string;
  sourceId: string;
}

const PAGE = 10;

/**
 * Kho bài gợi ý cho Đọc & dịch: bài mới của VOA Learning English (B1), BBC (B2),
 * The Conversation và ScienceDaily (C1), lọc theo cấp/nguồn. Bấm một bài =
 * nhập link đó như "dán link bài báo" (`onPick`) — AI chỉ dịch lúc đó.
 */
export default function ReadingLibrary({ onPick, busy }: { onPick: (url: string) => void; busy: boolean }) {
  const { t } = useLanguage();
  const [sources, setSources] = useState<ReadingSource[]>([]);
  const [articles, setArticles] = useState<LibraryArticle[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState("all");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/reading-library", { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tải được kho bài");
        setSources(json.sources ?? []);
        setArticles(json.articles ?? []);
      })
      .catch((err) => err.name !== "AbortError" && setError(err.message));
    return () => controller.abort();
  }, []);

  const byId = new Map(sources.map((s) => [s.id, s]));
  const visible = (articles ?? []).filter((a) => level === "all" || byId.get(a.sourceId)?.level === level);
  const levels = [...new Set(sources.map((s) => s.level))];

  return (
    <section className="space-y-3">
      <div>
        <p className="c-card-kicker">{t("Article library", "Kho bài")}</p>
        <p className="c-help">
          {t(
            "Fresh articles from learner-friendly and real news sources. Pick one to read and translate it.",
            "Bài mới từ nguồn viết cho người học và báo thật. Bấm một bài để đọc và dịch."
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => { setLevel("all"); setShown(PAGE); }} className={`c-chip ${level === "all" ? "c-chip-solid" : "c-chip-outline"}`}>
          {t("All levels", "Mọi cấp")}
        </button>
        {levels.map((lv) => (
          <button key={lv} onClick={() => { setLevel(lv); setShown(PAGE); }} className={`c-chip ${level === lv ? "c-chip-solid" : "c-chip-outline"}`}>
            {lv}
          </button>
        ))}
      </div>
      {error ? (
        <p className="c-help">{error}</p>
      ) : !articles ? (
        <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" />{t("Loading…", "Đang tải…")}</div>
      ) : visible.length === 0 ? (
        <p className="c-help">{t("No articles right now.", "Hiện chưa có bài nào.")}</p>
      ) : (
        <>
          <ul className="space-y-2">
            {visible.slice(0, shown).map((a) => {
              const s = byId.get(a.sourceId);
              return (
                <li key={a.url}>
                  <button
                    onClick={() => onPick(a.url)}
                    disabled={busy}
                    className="c-card p-4 w-full text-left flex items-start gap-3 hover:border-[var(--color-primary)] transition-colors"
                  >
                    <span className="flex-1 min-w-0 space-y-1">
                      <span className="block font-semibold leading-snug">{a.title}</span>
                      <span className="block c-stat-label truncate">
                        {s?.name}
                        {a.published && ` · ${new Date(a.published).toLocaleDateString("vi-VN")}`}
                      </span>
                    </span>
                    <span className="c-chip c-chip-outline flex-none">{s?.level}</span>
                    <Plus size={16} className="flex-none mt-1 text-[var(--color-text-muted)]" />
                  </button>
                </li>
              );
            })}
          </ul>
          {visible.length > shown && (
            <button onClick={() => setShown((n) => n + PAGE)} className="c-btn c-btn-secondary c-btn-sm">
              {t(`Show more (${visible.length - shown})`, `Xem thêm (${visible.length - shown})`)}
            </button>
          )}
        </>
      )}
    </section>
  );
}
