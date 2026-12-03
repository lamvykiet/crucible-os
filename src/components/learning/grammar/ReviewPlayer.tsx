"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/lib/LanguageContext";
import { reviewSet, reviewVerdict } from "@/lib/grammar/course";
import { loadCourse, postProgress } from "./api";
import DrillSession, { type DrillEntry, type DrillResult } from "./DrillSession";
import Summary from "./Summary";
import { BuildingState } from "./GrammarPlayer";
import { grammarPaths } from "./useGrammarHub";

const PER_POINT = 5;
const MAX_POINTS = 5;

/**
 * Ôn nhiều điểm một lượt (các điểm "Cần ôn" ở trang chính): mỗi điểm 5 câu,
 * không gợi ý, câu hay sai ra trước. Điểm chưa có câu luyện thì bỏ qua — ôn là
 * ôn thứ đã học, không soạn bài mới ở đây.
 */
export default function ReviewPlayer({ languageId, langCode, nodes }: { languageId: string; langCode: string; nodes: string[] }) {
  const { t } = useLanguage();
  const router = useRouter();
  const paths = grammarPaths(languageId);
  const [entries, setEntries] = useState<DrillEntry[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [seed] = useState(() => Date.now());
  const key = nodes.slice(0, MAX_POINTS).join(",");

  useEffect(() => {
    let cancelled = false;
    Promise.all(key.split(",").filter(Boolean).map((id) => loadCourse(langCode, id).catch(() => null)))
      .then((envs) => {
        if (cancelled) return;
        const out: DrillEntry[] = [];
        const names: Record<string, string> = {};
        envs.forEach((e, i) => {
          if (!e?.course) return;
          names[e.point.id] = e.point.title;
          for (const item of reviewSet(e.course, e.weakItems, PER_POINT, seed + i)) {
            out.push({ item, card: e.course.cards.find((c) => c.id === item.cardId), pointId: e.point.id, pointTitle: e.point.title });
          }
        });
        setTitles(names);
        setEntries(out);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      cancelled = true;
    };
  }, [key, langCode, seed]);

  if (error || !entries) return <BuildingState building={null} error={error} onRetry={() => router.refresh()} />;

  if (!entries.length) {
    return (
      <div className="c-card p-6 space-y-3">
        <p>{t("None of these points has practice questions yet — study them first.", "Các điểm này chưa có câu luyện — hãy học bài trước.")}</p>
        <button className="c-btn c-btn-secondary" onClick={() => router.push(paths.hub())}>{t("Back to the list", "Về danh sách")}</button>
      </div>
    );
  }

  if (result) {
    const rows = Object.entries(result.byPoint).map(([id, items]) => {
      const pct = items.length ? Math.round((items.filter((x) => x.ok).length / items.length) * 100) : 0;
      const v = reviewVerdict(pct);
      return {
        title: titles[id] ?? id,
        pct,
        verdict: v === "good" ? t("Still remembered well", "Vẫn nhớ tốt") : v === "weak" ? t("Practise the weak types", "Nên luyện lại dạng yếu") : t("Redo the guided lesson", "Nên học lại bài hướng dẫn"),
      };
    });
    return (
      <Summary
        title={t("Review finished", "Xong lượt ôn")}
        good={result.pct >= 80}
        stats={[
          { label: t("Accuracy", "Chính xác"), value: `${result.pct}%` },
          { label: t("Right first time", "Đúng ngay"), value: `${result.firstTry}/${result.n}` },
        ]}
        notes={[]}
        rows={rows}
        wrong={result.wrong}
        actions={[{ label: t("Back to the list", "Về danh sách"), href: paths.hub(), primary: true }]}
      />
    );
  }

  return (
    <DrillSession
      entries={entries}
      langCode={langCode}
      hints={false}
      onExit={() => router.push(paths.hub())}
      onPartial={(p) => {
        for (const [id, items] of Object.entries(p)) void postProgress(langCode, id, { type: "set-done", set: "review", pct: 0, partial: true, items });
      }}
      onFinish={async (r) => {
        await Promise.all(
          Object.entries(r.byPoint).map(([id, items]) =>
            postProgress(langCode, id, {
              type: "set-done",
              set: "review",
              pct: items.length ? Math.round((items.filter((x) => x.ok).length / items.length) * 100) : 0,
              partial: false,
              items,
            })
          )
        );
        setResult(r);
      }}
    />
  );
}
