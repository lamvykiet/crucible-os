"use client";

import { use } from "react";
import GrammarPoint from "@/components/learning/grammar/GrammarPoint";
import GrammarShell, { decodeParam } from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

/** Trang một điểm ngữ pháp: thang 3 bậc, bài hướng dẫn, hai bộ luyện, ôn tập. */
export default function GrammarPointPage({ params }: { params: Promise<{ id: string; point: string }> }) {
  const { id, point } = use(params);
  const { t } = useLanguage();
  const pointId = decodeParam(point);
  return (
    <GrammarShell languageId={id} back={{ href: grammarPaths(id).hub(), label: t("All grammar", "Danh sách ngữ pháp") }}>
      {(lang) => <GrammarPoint languageId={id} langCode={lang.code} pointId={pointId} />}
    </GrammarShell>
  );
}
