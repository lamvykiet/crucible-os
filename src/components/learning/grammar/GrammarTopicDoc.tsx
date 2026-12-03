"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, PlayCircle, RotateCcw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { GrammarNote } from "@/lib/grammar/types";
import type { CourseCard } from "@/lib/grammar/course";
import GrammarNotePanel from "../GrammarNotePanel";
import { postProgress } from "./api";
import { grammarPaths } from "./useGrammarHub";
import { TeachCard, SpeakButton, useCardKicker } from "./ui";

interface Section {
  id: string;
  title: string;
  level: string;
  note: GrammarNote | null;
  cards: Pick<CourseCard, "kind" | "title" | "body" | "formula" | "examples">[] | null;
  lesson: { summary: string; structures: { pattern: string; note: string }[]; examples: { sentence: string; note: string }[] } | null;
}

/**
 * Tài liệu của một chủ đề: mục lục, mỗi điểm một mục (ghi chú soạn tay + quy
 * tắc của khoá bài + bài cũ), nút "Luyện" từng điểm. Mở từ một điểm (`?node=`)
 * thì cuộn tới mục đó, đánh dấu "Điểm bạn đang học" và ghi đã đọc.
 */
export default function GrammarTopicDoc({ languageId, langCode, topicId, node }: { languageId: string; langCode: string; topicId: string; node: string | null }) {
  const { t } = useLanguage();
  const kicker = useCardKicker();
  const paths = grammarPaths(languageId);
  const [data, setData] = useState<{ topic: { id: string; title: string; familyTitle: string }; sections: Section[]; readMinutes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/learning/grammar/topic?lang=${encodeURIComponent(langCode)}&topic=${encodeURIComponent(topicId)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tải được tài liệu");
        setData(json);
        setError(null);
      })
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => controller.abort();
  }, [langCode, topicId, attempt]);

  // Cuộn tới điểm đang học + ghi "đã đọc" một lần mỗi điểm trong phiên.
  useEffect(() => {
    if (!data || !node) return;
    document.getElementById(`sec-${node}`)?.scrollIntoView({ block: "start" });
    const key = `grammar:doc-read:${node}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    void postProgress(langCode, node, { type: "doc-read" });
  }, [data, node, langCode]);

  if (error) {
    return (
      <div className="space-y-3">
        <div className="c-alert c-alert-error"><AlertCircle size={18} className="icon" /><p>{error}</p></div>
        <button className="c-btn c-btn-secondary" onClick={() => setAttempt((n) => n + 1)}><RotateCcw size={15} /> {t("Try again", "Thử lại")}</button>
      </div>
    );
  }
  if (!data) return <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" /> {t("Loading…", "Đang tải…")}</div>;
  if (!data.sections.length) return <p className="c-help">{t("This topic has no notes yet.", "Chủ đề này chưa có tài liệu.")}</p>;

  const startHref = node ? paths.point(node) : paths.topicLearn(topicId);

  return (
    <div className="space-y-6">
      <section className="c-card p-6 md:p-8 space-y-3">
        <p className="c-card-kicker">{t("Grammar notes", "Tài liệu ngữ pháp")} · {data.topic.familyTitle}</p>
        <h1 className="c-h2">{data.topic.title}</h1>
        <p className="c-help">{t(`${data.readMinutes} min read · ${data.sections.length} points`, `${data.readMinutes} phút đọc · ${data.sections.length} điểm`)}</p>
        <Link href={startHref} className="c-btn c-btn-primary"><PlayCircle size={16} /> {t("Start learning", "Bắt đầu học")}</Link>
      </section>

      <nav className="c-card p-5 space-y-1" aria-label={t("Contents", "Mục lục")}>
        <p className="c-stat-label">{t("Contents", "Mục lục")}</p>
        <ol className="list-decimal pl-5 space-y-1">
          {data.sections.map((s) => (
            <li key={s.id}><a href={`#sec-${s.id}`} className="hover:underline">{s.title}</a> <span className="c-help">{s.level}</span></li>
          ))}
        </ol>
      </nav>

      {data.sections.map((s) => (
        <section key={s.id} id={`sec-${s.id}`} className="c-card p-6 md:p-8 space-y-5 scroll-mt-24">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap gap-2">
                <span className="c-chip c-chip-outline">{s.level}</span>
                {s.id === node && <span className="c-chip c-chip-solid">{t("The point you're studying", "Điểm bạn đang học")}</span>}
              </div>
              <h2 className="c-h3">{s.title}</h2>
            </div>
            <Link href={paths.point(s.id)} className="c-btn c-btn-secondary c-btn-sm">{t(`Practise: ${s.title}`, `Luyện: ${s.title}`)}</Link>
          </div>

          {s.cards?.map((c, i) => (
            <div key={i} className="border-t border-[var(--color-border)] pt-5 first:border-0 first:pt-0">
              <TeachCard card={{ id: `${s.id}-${i}`, ...c }} kicker={kicker({ id: "", ...c })} langCode={langCode} />
            </div>
          ))}

          {s.lesson && (
            <div className="space-y-3">
              <p className="leading-relaxed">{s.lesson.summary}</p>
              {s.lesson.structures.length > 0 && (
                <div className="rounded-xl p-4 bg-[var(--color-surface-2)] space-y-1">
                  {s.lesson.structures.map((x) => <p key={x.pattern} className="font-mono text-sm">{x.pattern} <span className="c-help font-sans">— {x.note}</span></p>)}
                </div>
              )}
              <ul className="space-y-2">
                {s.lesson.examples.map((e) => (
                  <li key={e.sentence} className="flex items-start gap-2">
                    <SpeakButton text={e.sentence} langCode={langCode} />
                    <span className="pt-1.5">{e.sentence} <span className="c-help">— {e.note}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {s.note && <GrammarNotePanel note={s.note} />}

          {!s.cards && !s.lesson && !s.note && (
            <p className="c-help">{t("Open the lesson once and its rules will appear here.", "Mở bài học một lần thì các quy tắc sẽ hiện ở đây.")}</p>
          )}
        </section>
      ))}

      <section className="c-card p-6 flex flex-wrap items-center justify-between gap-3">
        <p>{t("Done reading? Practise right away so it sticks.", "Đọc xong thì luyện liền cho nhớ.")}</p>
        <div className="flex gap-2">
          <Link href={paths.hub("core")} className="c-btn c-btn-secondary">{t("Back to the list", "Về danh sách")}</Link>
          <Link href={startHref} className="c-btn c-btn-primary">{t("Start learning", "Bắt đầu học")}</Link>
        </div>
      </section>
    </div>
  );
}
