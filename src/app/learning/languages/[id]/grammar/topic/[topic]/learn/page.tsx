"use client";

import { use } from "react";
import TopicCourse from "@/components/learning/grammar/TopicCourse";
import GrammarShell, { decodeParam } from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

/** Học A→Z một chủ đề: các điểm của nhóm là các chương, xếp theo cấp. */
export default function GrammarTopicLearnPage({ params }: { params: Promise<{ id: string; topic: string }> }) {
  const { id, topic } = use(params);
  const { t } = useLanguage();
  return (
    <GrammarShell languageId={id} back={{ href: grammarPaths(id).hub("core"), label: t("All grammar", "Danh sách ngữ pháp") }}>
      {(lang) => <TopicCourse languageId={id} langCode={lang.code} topicId={decodeParam(topic)} />}
    </GrammarShell>
  );
}
