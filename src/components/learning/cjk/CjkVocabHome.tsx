"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, RotateCcw, ArrowRight, BookOpen } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import { vocabPaths, CJK_FONT } from "./shared";

interface PathCard {
  id: string; group: string; title: string; level: string;
  setCount: number; wordCount: number; added: number; mastered: number; learned: number; sample: string[];
}
interface HomeData {
  language: { id: string; code: string; name: string; nativeName: string | null };
  sources: string[];
  stats: { added: number; learned: number; mastered: number; due: number; totalWords: number };
  paths: PathCard[];
}

/**
 * Trang chính phần từ vựng của Trung / Đài / Nhật / Hàn — kiểu "Bộ từ vựng" của VocaPy:
 * số liệu tổng, nút ôn tập hôm nay, dải chọn nhóm lộ trình (HSK 3.0, TOCFL, JLPT, chủ đề…)
 * và lưới lộ trình kèm tiến độ.
 */
export default function CjkVocabHome({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState(false);
  const [group, setGroup] = useState<string>("all");
  const links = vocabPaths(languageId);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk?lang=${languageId}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setData(d))
      .catch((e) => e?.name !== "AbortError" && setError(true));
    return () => c.abort();
  }, [languageId]);

  const groups = useMemo(() => [...new Set((data?.paths ?? []).map((p) => p.group))], [data]);
  const shown = (data?.paths ?? []).filter((p) => group === "all" || p.group === group);
  // Lộ trình đang học dở: đã thêm ít nhất một bộ nhưng chưa thêm hết.
  const current = (data?.paths ?? []).find((p) => p.added > 0 && p.added < p.setCount);

  if (error) return <p className="c-alert c-alert-error">{t("Could not load the word bank.", "Không tải được kho từ.")}</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const s = data.stats;
  const pct = s.added ? Math.round((s.mastered / s.added) * 100) : 0;

  return (
    <div className="space-y-8">
      <Crumbs items={[{ label: t("Skills", "Bảng kỹ năng"), href: `/learning/languages/${languageId}` }, { label: t("Vocabulary", "Từ vựng") }]} />
      <div>
        <p className="c-kicker">{data.language.nativeName}</p>
        <h1 className="c-h1">{t("Word sets", "Bộ từ vựng")}</h1>
        <p className="c-card-body mt-2 max-w-2xl">
          {t(
            `${s.totalWords.toLocaleString()} words grouped by exam level and topic. Add a set to study it — every word becomes a spaced-repetition card, and the games pick the question type by how well you know it.`,
            `${s.totalWords.toLocaleString("vi-VN")} từ, xếp theo cấp thi và chủ đề. Thêm một bộ để học — mỗi từ thành một thẻ ôn ngắt quãng, và trò chơi chọn kiểu câu hỏi theo mức bạn đã thuộc.`
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          [t("Words added", "Tổng từ"), s.added.toLocaleString("vi-VN")],
          [t("Learned", "Đã học"), s.learned.toLocaleString("vi-VN")],
          [t("Known", "Đã thuộc"), s.mastered.toLocaleString("vi-VN")],
          [t("Progress", "Tiến độ"), `${pct}%`],
        ].map(([label, value]) => (
          <div key={label} className="c-card p-5">
            <p className="c-stat-label">{label}</p>
            <p className="c-metric-value">{value}</p>
          </div>
        ))}
      </div>

      <div className="c-card p-6 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[220px]">
          <h2 className="c-h4">{s.due ? t(`${s.due} words to review today`, `${s.due} từ cần ôn hôm nay`) : t("Nothing due right now", "Chưa có từ nào tới hạn ôn")}</h2>
          <p className="c-help mt-1">
            {current
              ? t(`Continue: ${current.title} — ${current.added} of ${current.setCount} sets added.`, `Học tiếp: ${current.title} — đã thêm ${current.added}/${current.setCount} bộ.`)
              : t("Pick a path below and add its first set.", "Chọn một lộ trình bên dưới và thêm bộ đầu tiên.")}
          </p>
        </div>
        {s.due > 0 && (
          <Link href={links.review} className="c-btn c-btn-primary">
            <RotateCcw size={16} /> {t("Review now", "Ôn ngay")}
          </Link>
        )}
        {current && (
          <Link href={links.path(current.id)} className="c-btn c-btn-secondary">
            {t("Next set", "Bộ tiếp theo")} <ArrowRight size={16} />
          </Link>
        )}
      </div>

      <section className="space-y-4">
        <h2 className="c-h3">{t("Learning paths", "Lộ trình học")}</h2>
        <div className="flex flex-wrap gap-2" role="tablist">
          {["all", ...groups].map((g) => (
            <button
              key={g}
              role="tab"
              aria-selected={group === g}
              onClick={() => setGroup(g)}
              className={`c-chip ${group === g ? "c-chip-solid" : "c-chip-outline"}`}
            >
              {g === "all" ? t("All", "Tất cả") : g}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((p) => {
            const done = p.wordCount ? Math.round((p.mastered / p.wordCount) * 100) : 0;
            return (
              <Link key={p.id} href={links.path(p.id)} className="c-card p-5 space-y-3 hover:-translate-y-0.5 transition-transform">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="c-h5">{p.title}</h3>
                  <span className="c-chip c-chip-outline shrink-0"><BookOpen size={12} /> {p.setCount} {t("sets", "bộ")}</span>
                </div>
                <p className="text-xl text-[var(--color-text-muted)] truncate" style={CJK_FONT}>{p.sample.join(" · ")}</p>
                <div className="space-y-1">
                  <div className="c-progress"><span style={{ width: `${done}%` }} /></div>
                  <p className="c-help">
                    {t(`${p.wordCount} words · ${p.mastered} known`, `${p.wordCount.toLocaleString("vi-VN")} từ · đã thuộc ${p.mastered}`)}
                    {p.added > 0 && t(` · ${p.added} sets added`, ` · đã thêm ${p.added} bộ`)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <details className="c-help">
        <summary className="cursor-pointer">{t("Data sources", "Nguồn dữ liệu")}</summary>
        <ul className="mt-2 list-disc pl-5 space-y-1">{data.sources.map((x) => <li key={x}>{x}</li>)}</ul>
      </details>
    </div>
  );
}
