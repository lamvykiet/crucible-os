"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, BookOpen } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";
import { RUNG_NAMES, isRuleCard } from "@/lib/grammar/course";
import { postProgress, type ProgressReply } from "./api";
import GuidedSession from "./GuidedSession";
import Summary from "./Summary";
import { BuildingState, useEnsureCourse, useRungMessage } from "./GrammarPlayer";
import { grammarPaths, useGrammarHub } from "./useGrammarHub";
import { TeachCard } from "./ui";

/**
 * Học A→Z một chủ đề (một nhóm của khung, vd "Hiện tại hoàn thành"): mỗi điểm
 * của nhóm là một chương, xếp theo cấp; mỗi chương là trọn một bài hướng dẫn với
 * kiểm tra cuối riêng. Bắt đầu từ chương đầu tiên chưa xong.
 */
export default function TopicCourse({ languageId, langCode, topicId }: { languageId: string; langCode: string; topicId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const paths = grammarPaths(languageId);
  const hub = useGrammarHub(langCode, languageId);
  const rungMessage = useRungMessage();

  const topic = useMemo(() => {
    for (const f of hub.data?.families ?? []) for (const g of f.groups) if (g.id === topicId) return g;
    return null;
  }, [hub.data, topicId]);
  const chapters = useMemo(() => {
    const lv = hub.data?.levels ?? [];
    return [...(topic?.points ?? [])].sort((a, b) => lv.indexOf(a.level) - lv.indexOf(b.level));
  }, [topic, hub.data]);

  const [index, setIndex] = useState<number | null>(null);
  const [screen, setScreen] = useState<"def" | "bridge" | "lesson" | "done">("def");
  const [results, setResults] = useState<Record<string, ProgressReply | null>>({});
  const [started] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  const startIndex = useMemo(() => {
    const i = chapters.findIndex((p) => !hub.data?.progress[p.id]?.guidedDone);
    return i < 0 ? 0 : i;
  }, [chapters, hub.data]);
  const k = index ?? startIndex;
  const chapter = chapters[k];

  if (hub.loading && !hub.data) {
    return (
      <div className="c-card p-6 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> {t("Loading…", "Đang tải…")}</div>
    );
  }
  if (!topic || !chapters.length) {
    return (
      <div className="c-card p-6 space-y-3">
        <p>{t("This topic has no lessons yet.", "Chủ đề này chưa có bài học.")}</p>
        <Link href={paths.hub("core")} className="c-btn c-btn-secondary">{t("Back to the list", "Về danh sách")}</Link>
      </div>
    );
  }

  if (screen === "done") {
    const doneCount = chapters.filter((p) => (results[p.id]?.rungAfter ?? hub.data?.progress[p.id]?.rung ?? 0) >= 2).length;
    return (
      <Summary
        title={t(`A→Z finished · ${topic.title}`, `Xong bài A→Z · ${topic.title}`)}
        good
        stats={[
          { label: t("Chapters", "Chương"), value: String(chapters.length) },
          { label: t("Got it", "Đã nắm"), value: `${doneCount}/${chapters.length}` },
          { label: t("Time", "Thời gian"), value: `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}` },
        ]}
        notes={chapters.map((p, i) => {
          const r = results[p.id]?.rungAfter ?? hub.data?.progress[p.id]?.rung ?? 0;
          return `${i + 1}. ${p.title} — ${p.level} · ${t(`Level ${r}`, `Bậc ${r}`)} · ${t(RUNG_NAMES[r].en, RUNG_NAMES[r].vi)}`;
        })}
        actions={[
          { label: t("Back to the list", "Về danh sách"), href: paths.hub("core"), primary: true },
          { label: t("Read the notes", "Đọc tài liệu"), href: paths.topic(topicId) },
        ]}
      />
    );
  }

  return (
    <Chapter
      key={chapter.id}
      languageId={languageId}
      langCode={langCode}
      topicId={topicId}
      pointId={chapter.id}
      title={chapter.title}
      level={chapter.level}
      k={k}
      total={chapters.length}
      screen={screen}
      prevTitle={k > (index === null ? -1 : 0) && k > 0 && results[chapters[k - 1].id] !== undefined ? chapters[k - 1].title : null}
      prevMessage={k > 0 && results[chapters[k - 1].id] !== undefined ? rungMessage(results[chapters[k - 1].id]) : null}
      doneCount={chapters.filter((p) => results[p.id] !== undefined || hub.data?.progress[p.id]?.guidedDone).length}
      onScreen={setScreen}
      onLeave={() => router.push(paths.hub("core"))}
      onChapterDone={(reply) => {
        setResults((r) => ({ ...r, [chapter.id]: reply }));
        if (k + 1 >= chapters.length) {
          setElapsed(Math.round((Date.now() - started) / 1000));
          setScreen("done");
        } else {
          setIndex(k + 1);
          setScreen("bridge");
        }
      }}
    />
  );
}

function Chapter({
  languageId, langCode, topicId, pointId, title, level, k, total, screen, prevTitle, prevMessage, doneCount, onScreen, onLeave, onChapterDone,
}: {
  languageId: string; langCode: string; topicId: string; pointId: string; title: string; level: string;
  k: number; total: number; screen: "def" | "bridge" | "lesson" | "done";
  prevTitle: string | null; prevMessage: string | null; doneCount: number;
  onScreen: (s: "def" | "bridge" | "lesson") => void;
  onLeave: () => void;
  onChapterDone: (reply: ProgressReply | null) => void;
}) {
  const { t } = useLanguage();
  const paths = grammarPaths(languageId);
  const { env, building, error, ready, retry } = useEnsureCourse(langCode, pointId, false);

  if (!ready || !env?.course) return <BuildingState building={building} error={error} onRetry={retry} />;
  const course = env.course;
  const rules = course.cards.filter(isRuleCard);

  // Thẻ tổng quan chỉ trước chương đầu tiên.
  if (screen === "def" && k === 0) {
    const intro = course.cards.find((c) => c.kind === "intro");
    if (intro) {
      return (
        <section className="c-card p-6 md:p-8 space-y-6">
          <TeachCard card={intro} kicker={t("Overview", "Tổng quan")} langCode={langCode} />
          <button className="c-btn c-btn-primary" onClick={() => onScreen("bridge")}>{t("Continue", "Tiếp tục")}</button>
        </section>
      );
    }
  }

  if (screen !== "lesson") {
    return (
      <section className="c-card p-6 md:p-8 space-y-5">
        {prevTitle && (
          <div className="c-alert c-alert-success">
            <div className="space-y-1">
              <p className="font-semibold">{t(`Finished chapter ${k}: ${prevTitle}`, `Xong Chương ${k}: ${prevTitle}`)}</p>
              {prevMessage && <p>{prevMessage}</p>}
            </div>
          </div>
        )}
        <p className="c-stat-label">{t(`Whole topic: ${doneCount}/${total} chapters done`, `Cả chủ đề: ${doneCount}/${total} chương đã xong`)}</p>
        <div className="space-y-2">
          <span className="c-chip c-chip-outline">{t(`Chapter ${k + 1}`, `Chương ${k + 1}`)}</span>
          <h2 className="c-h3">{title}</h2>
          <p className="c-help">{t(`Level ${level} · ${rules.length} rules:`, `Cấp ${level} · ${rules.length} quy tắc:`)}</p>
          <ol className="list-decimal pl-5 space-y-1">
            {rules.map((r) => <li key={r.id}>{r.title}</li>)}
          </ol>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="c-btn c-btn-primary" onClick={() => onScreen("lesson")}>{t("Start chapter", "Bắt đầu chương")}</button>
          <Link href={paths.topic(topicId, pointId)} className="c-btn c-btn-tertiary"><BookOpen size={15} /> {t("Read the notes", "Đọc tài liệu")}</Link>
        </div>
      </section>
    );
  }

  return (
    <GuidedSession
      course={course}
      langCode={langCode}
      pointId={pointId}
      saved={env.guidedState}
      restart={false}
      again={env.progress.guidedDone}
      docHref={paths.topic(topicId, pointId)}
      stagePrefix={t(`Chapter ${k + 1}/${total}`, `Chương ${k + 1}/${total}`)}
      onLeave={onLeave}
      onFinish={async (s) => {
        const reply = await postProgress(langCode, pointId, { type: "guided-done", pct: s.exitPct ?? 100 });
        onChapterDone(reply);
      }}
    />
  );
}
