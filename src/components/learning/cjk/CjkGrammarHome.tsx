"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Search, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import type { GrammarFamily } from "@/lib/grammar/types";

interface Progress { sets: number; done: number; correct: number; total: number }
interface HomeData {
  language: { id: string; code: string; name: string };
  scale: string;
  levels: string[];
  families: GrammarFamily[];
  progress: Record<string, Progress>;
}

type Status = "all" | "new" | "doing" | "done";

export const grammarSetPaths = (languageId: string) => {
  const base = `/learning/languages/${languageId}/grammar-sets`;
  return {
    home: base,
    point: (pointId: string) => `${base}/${encodeURIComponent(pointId)}`,
    set: (pointId: string, n: number) => `${base}/${encodeURIComponent(pointId)}/${n}`,
  };
};

const statusOf = (p?: Progress): Exclude<Status, "all"> => (!p || p.done === 0 ? "new" : p.done >= p.sets ? "done" : "doing");

/**
 * Bộ luyện ngữ pháp (kiểu VocaPy): danh sách điểm ngữ pháp theo cấp, lọc trạng thái
 * Chưa luyện / Đang luyện / Hoàn thành, tìm kiếm. Bấm một điểm để vào các bộ 10 câu.
 */
export default function CjkGrammarHome({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<string>("all");
  const [status, setStatus] = useState<Status>("all");
  const [q, setQ] = useState("");
  const paths = grammarSetPaths(languageId);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk/grammar?lang=${languageId}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch((e) => e?.name !== "AbortError" && setError(t("Could not load grammar.", "Không tải được danh sách ngữ pháp.")));
    return () => c.abort();
  }, [languageId, t]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.families
      .map((f) => ({
        ...f,
        groups: f.groups
          .map((g) => ({
            ...g,
            points: g.points.filter(
              (p) =>
                (level === "all" || p.level === level) &&
                (status === "all" || statusOf(data.progress[p.id]) === status) &&
                (!needle || p.title.toLowerCase().includes(needle))
            ),
          }))
          .filter((g) => g.points.length),
      }))
      .filter((f) => f.groups.length);
  }, [data, level, status, q]);

  if (!data && !error) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const all = data ? data.families.flatMap((f) => f.groups.flatMap((g) => g.points)) : [];
  const count = (s: Exclude<Status, "all">) => all.filter((p) => statusOf(data?.progress[p.id]) === s).length;

  return (
    <div className="space-y-8">
      <Crumbs items={[{ label: t("Skills", "Bảng kỹ năng"), href: `/learning/languages/${languageId}` }, { label: t("Grammar practice", "Luyện ngữ pháp") }]} />
      <div>
        <h1 className="c-h1">{t("Grammar practice", "Luyện ngữ pháp")}</h1>
        <p className="c-card-body mt-2 max-w-2xl">
          {t(
            "Each grammar point has sets of 10 questions: multiple choice, word order, matching and typing. Your best score per set is kept.",
            "Mỗi điểm ngữ pháp có các bộ 10 câu: chọn đáp án, xếp câu, nối cặp và gõ đáp án. Giữ điểm tốt nhất của từng bộ."
          )}
        </p>
      </div>
      {error && <p className="c-alert c-alert-error">{error}</p>}

      {data && (
        <>
          <div className="flex flex-wrap gap-6">
            <div><p className="c-stat-label">{t("Points", "Điểm ngữ pháp")}</p><p className="c-metric-value-sm">{all.length}</p></div>
            <div><p className="c-stat-label">{t("In progress", "Đang luyện")}</p><p className="c-metric-value-sm">{count("doing")}</p></div>
            <div><p className="c-stat-label">{t("Completed", "Hoàn thành")}</p><p className="c-metric-value-sm">{count("done")}</p></div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {["all", ...data.levels].map((l) => (
                <button key={l} onClick={() => setLevel(l)} className={`c-chip ${level === l ? "c-chip-solid" : "c-chip-outline"}`}>
                  {l === "all" ? t("All levels", "Mọi cấp") : `${data.scale} ${l}`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["all", t("All", "Tất cả")],
                  ["new", t("Not started", "Chưa luyện")],
                  ["doing", t("In progress", "Đang luyện")],
                  ["done", t("Completed", "Hoàn thành")],
                ] as [Status, string][]
              ).map(([s, label]) => (
                <button key={s} onClick={() => setStatus(s)} className={`c-chip ${status === s ? "c-chip-solid" : "c-chip-outline"}`}>
                  {label}
                </button>
              ))}
              <label className="relative ml-auto w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search…", "Tìm…")} className="c-input w-full pl-8" />
              </label>
            </div>
          </div>

          {!rows.length && <p className="c-help">{t("Nothing matches.", "Không có điểm nào khớp bộ lọc.")}</p>}

          {rows.map((f) => (
            <section key={f.id} className="space-y-3">
              <h2 className="c-h3">{f.title}</h2>
              {f.groups.map((g) => (
                <div key={g.id} className="c-card p-0 overflow-hidden">
                  <p className="c-stat-label px-4 pt-3 pb-1">{g.title}</p>
                  <ul className="divide-y divide-[var(--color-border)]">
                    {g.points.map((p) => {
                      const pr = data.progress[p.id];
                      const st = statusOf(pr);
                      return (
                        <li key={p.id}>
                          <Link href={paths.point(p.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-surface-2)]">
                            <span className="c-chip c-chip-outline flex-none">{p.level}</span>
                            <span className="flex-1 min-w-0">{p.title}</span>
                            {st === "done" && pr ? (
                              <span className="c-chip c-chip-success flex-none">{Math.round((pr.correct / Math.max(1, pr.total)) * 100)}%</span>
                            ) : st === "doing" && pr ? (
                              <span className="c-chip c-chip-warning flex-none">{pr.done}/{pr.sets} {t("sets", "bộ")}</span>
                            ) : null}
                            <ChevronRight size={16} className="flex-none text-[var(--color-text-faint)]" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
