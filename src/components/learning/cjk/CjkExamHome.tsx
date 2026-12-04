"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Timer, BookOpenCheck, Clock, ListChecks } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import { examMinutes, examCount, type ExamDef } from "@/lib/cjk/exams";

interface HistoryRow {
  id: string; examId: string; mode: string; startedAt: string; finishedAt: string | null;
  score: number | null; max: number | null; passed: boolean | null;
}

/**
 * Luyện đề (kiểu VocaPy): chọn cấp → xem cấu trúc đề → Thi thử (bấm giờ từng phần, nghe
 * tối đa 2 lần) hoặc Luyện tập (không giờ). Mỗi lần bấm là một đề MỚI do AI soạn.
 */
export default function CjkExamHome({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [data, setData] = useState<{ exams: ExamDef[]; history: HistoryRow[]; language: { name: string } } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk/exam?lang=${languageId}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setData(d);
        setOpen(d.exams[0]?.id ?? null);
      })
      .catch((e) => e?.name !== "AbortError" && setError(t("Could not load exams.", "Không tải được danh sách đề.")));
    return () => c.abort();
  }, [languageId, t]);

  const start = async (examId: string, mode: "timed" | "practice") => {
    setBusy(`${examId}:${mode}`);
    setError(null);
    try {
      const res = await fetch("/api/learning/cjk/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: languageId, examId, mode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "error");
      router.push(`/learning/languages/${languageId}/exam/${json.id}`);
    } catch (e) {
      setError((e as Error).message || t("Could not create the exam.", "Chưa soạn được đề."));
      setBusy(null);
    }
  };

  if (!data && !error) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;
  const exams = data?.exams ?? [];
  const title = (id: string) => exams.find((e) => e.id === id)?.title ?? id;

  return (
    <div className="space-y-8">
      <Crumbs items={[{ label: t("Skills", "Bảng kỹ năng"), href: `/learning/languages/${languageId}` }, { label: t("Practice tests", "Luyện đề") }]} />
      <div>
        <h1 className="c-h1">{t("Practice tests", "Luyện đề")}</h1>
        <p className="c-card-body mt-2 max-w-2xl">
          {t(
            "Shortened papers that follow the real exam's sections and question types. Each paper is newly written by AI (not an official exam); scores are scaled to the real total.",
            "Đề rút gọn theo đúng các phần và dạng câu của đề thật. Mỗi đề do AI soạn mới (không phải đề thi chính thức); điểm quy theo tỉ lệ về thang điểm thật."
          )}
        </p>
      </div>
      {error && <p className="c-alert c-alert-error">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {exams.map((e) => (
          <button key={e.id} onClick={() => setOpen(e.id)} className={`c-chip ${open === e.id ? "c-chip-solid" : "c-chip-outline"}`}>
            {e.title}
          </button>
        ))}
      </div>

      {exams.filter((e) => e.id === open).map((e) => (
        <div key={e.id} className="c-card p-6 space-y-5">
          <div className="flex flex-wrap gap-6">
            <div><p className="c-stat-label"><Clock size={12} className="inline" /> {t("Time", "Thời gian")}</p><p className="c-metric-value-sm">{examMinutes(e)}′</p></div>
            <div><p className="c-stat-label"><ListChecks size={12} className="inline" /> {t("Questions", "Số câu")}</p><p className="c-metric-value-sm">{examCount(e)}</p></div>
            <div><p className="c-stat-label">{t("Pass", "Điểm đạt")}</p><p className="c-metric-value-sm">{e.passScore}/{e.maxScore}</p></div>
          </div>
          <div className="c-tbl-scroll">
            <table className="c-table w-full text-sm">
              <thead><tr><th className="text-left">{t("Section", "Phần thi")}</th><th className="text-left">{t("Question types", "Dạng câu")}</th><th>{t("Qs", "Số câu")}</th><th>{t("Min", "Phút")}</th></tr></thead>
              <tbody>
                {e.sections.map((s) => (
                  <tr key={s.id}><td>{s.title}</td><td className="text-[var(--color-text-muted)]">{s.kinds}</td><td className="text-center">{s.count}</td><td className="text-center">{s.minutes}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {e.sectionFloor > 0 && <p className="c-help">{t("Each section also has a minimum score, as in the real JLPT.", "Mỗi phần còn có điểm sàn, giống JLPT thật.")}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="c-btn c-btn-primary" disabled={!!busy} onClick={() => start(e.id, "timed")}>
              {busy === `${e.id}:timed` ? <Loader2 size={16} className="animate-spin" /> : <Timer size={16} />} {t("Timed mock test", "Thi thử (bấm giờ)")}
            </button>
            <button className="c-btn c-btn-secondary" disabled={!!busy} onClick={() => start(e.id, "practice")}>
              {busy === `${e.id}:practice` ? <Loader2 size={16} className="animate-spin" /> : <BookOpenCheck size={16} />} {t("Practice (no timer)", "Luyện tập (không giờ)")}
            </button>
          </div>
          {busy && <p className="c-help">{t("Writing a new paper — about 20–40 seconds…", "Đang soạn đề mới — khoảng 20–40 giây…")}</p>}
        </div>
      ))}

      <section className="space-y-3">
        <h2 className="c-h3">{t("History", "Lịch sử làm bài")}</h2>
        {!data?.history.length ? (
          <p className="c-help">{t("No attempts yet.", "Chưa làm đề nào.")}</p>
        ) : (
          <ul className="c-card p-0 divide-y divide-[var(--color-border)]">
            {data.history.map((h) => (
              <li key={h.id}>
                <Link href={`/learning/languages/${languageId}/exam/${h.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-surface-2)]">
                  <span className="flex-1">
                    <span className="font-medium">{title(h.examId)}</span>
                    <span className="c-help ml-2">{new Date(h.startedAt).toLocaleDateString("vi-VN")} · {h.mode === "timed" ? t("timed", "thi thử") : t("practice", "luyện tập")}</span>
                  </span>
                  {h.score === null ? (
                    <span className="c-chip c-chip-warning">{t("In progress", "Đang làm")}</span>
                  ) : (
                    <span className={`c-chip ${h.passed ? "c-chip-success" : "c-chip-error"}`}>{h.score}/{h.max}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
