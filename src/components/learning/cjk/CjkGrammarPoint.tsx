"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Play, BookOpen, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { grammarSetPaths } from "./CjkGrammarHome";

interface PointData {
  language: { id: string; code: string; name: string };
  point: { id: string; title: string; level: string };
  group: string;
  family: string;
  generated: boolean;
  total: number;
  sets: { size: number; best: { correct: number; total: number } | null }[];
}

/**
 * Một điểm ngữ pháp: các bộ 10 câu và điểm tốt nhất. Lần đầu bấm "Bắt đầu" thì AI soạn
 * ~20 câu (một lần, giữ lại để làm lại đúng bộ cũ). Lý thuyết nằm ở trang ngữ pháp sẵn có.
 */
export default function CjkGrammarPoint({ languageId, pointId }: { languageId: string; pointId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [data, setData] = useState<PointData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paths = grammarSetPaths(languageId);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk/grammar?lang=${languageId}&point=${encodeURIComponent(pointId)}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch((e) => e?.name !== "AbortError" && setError(t("Grammar point not found.", "Không tìm thấy điểm ngữ pháp này.")));
    return () => c.abort();
  }, [languageId, pointId, t]);

  const start = async () => {
    if (!data) return;
    if (data.generated) {
      const next = data.sets.findIndex((s) => !s.best);
      router.push(paths.set(pointId, (next < 0 ? 0 : next) + 1));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/learning/cjk/grammar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: languageId, point: pointId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "error");
      router.push(paths.set(pointId, 1));
    } catch (e) {
      setError((e as Error).message || t("Could not create questions.", "Chưa soạn được câu luyện."));
      setBusy(false);
    }
  };

  if (!data && !error) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;
  const next = data?.sets.findIndex((s) => !s.best) ?? -1;

  return (
    <div className="space-y-8">
      <Crumbs
        items={[
          { label: t("Skills", "Bảng kỹ năng"), href: `/learning/languages/${languageId}` },
          { label: t("Grammar practice", "Luyện ngữ pháp"), href: paths.home },
          { label: data?.point.title ?? "…" },
        ]}
      />
      {error && <p className="c-alert c-alert-error">{error}</p>}
      {data && (
        <>
          <div>
            <p className="c-overline">{data.family} · {data.group} · {data.point.level}</p>
            <h1 className="c-h1 mt-1">{data.point.title}</h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="c-btn c-btn-primary" disabled={busy} onClick={start}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
              {!data.generated
                ? t("Start practice", "Bắt đầu luyện tập")
                : next < 0
                  ? t("Practise again", "Luyện lại bộ 1")
                  : next === 0
                    ? t("Start practice", "Bắt đầu luyện tập")
                    : t(`Continue set ${next + 1}`, `Làm tiếp bộ ${next + 1}`)}
            </button>
            <Link className="c-btn c-btn-secondary" href={grammarPaths(languageId).point(pointId)}>
              <BookOpen size={16} /> {t("Read the lesson", "Đọc lý thuyết")}
            </Link>
          </div>
          {busy && <p className="c-help">{t("Writing about 20 questions — 10–20 seconds…", "Đang soạn khoảng 20 câu — 10–20 giây…")}</p>}

          {data.generated && (
            <section className="space-y-3">
              <h2 className="c-h3">{t("Practice sets", "Các bộ luyện")}</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.sets.map((s, i) => {
                  const pct = s.best ? Math.round((s.best.correct / Math.max(1, s.best.total)) * 100) : null;
                  return (
                    <li key={i}>
                      <Link href={paths.set(pointId, i + 1)} className="c-card p-5 flex items-center gap-4 hover:-translate-y-0.5 transition-transform">
                        <span className="flex-1">
                          <span className="c-h5 block">{t(`Set ${i + 1}`, `Bộ ${i + 1}`)}</span>
                          <span className="c-help">{s.size} {t("questions", "câu")}</span>
                        </span>
                        {s.best ? (
                          <span className={`c-chip ${pct === 100 ? "c-chip-success" : pct! >= 70 ? "c-chip-outline" : "c-chip-warning"}`}>
                            {pct === 100 && <CheckCircle2 size={12} />} {s.best.correct}/{s.best.total}
                          </span>
                        ) : (
                          <span className="c-help">{t("Not done", "Chưa làm")}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="c-help">
                {t(
                  "Questions are written by AI once for this point and kept, so you can redo the same set.",
                  "Câu luyện do AI soạn một lần cho điểm này rồi giữ lại, nên làm lại vẫn đúng bộ cũ."
                )}
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
