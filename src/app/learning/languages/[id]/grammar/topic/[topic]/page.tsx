"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import GrammarTopicDoc from "@/components/learning/grammar/GrammarTopicDoc";
import GrammarShell, { decodeParam } from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

/** Tài liệu của một chủ đề; ?node= cuộn tới điểm đang học. */
export default function GrammarTopicPage({ params }: { params: Promise<{ id: string; topic: string }> }) {
  const { id, topic } = use(params);
  return (
    <Suspense>
      <Inner id={id} topicId={decodeParam(topic)} />
    </Suspense>
  );
}

function Inner({ id, topicId }: { id: string; topicId: string }) {
  const { t } = useLanguage();
  const node = useSearchParams().get("node");
  const paths = grammarPaths(id);
  return (
    <GrammarShell
      languageId={id}
      back={node ? { href: paths.point(node), label: t("Back to the point", "Về điểm ngữ pháp") } : { href: paths.hub("core"), label: t("All grammar", "Danh sách ngữ pháp") }}
    >
      {(lang) => <GrammarTopicDoc languageId={id} langCode={lang.code} topicId={topicId} node={node} />}
    </GrammarShell>
  );
}
