"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import ReviewPlayer from "@/components/learning/grammar/ReviewPlayer";
import GrammarShell from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

/** Ôn nhiều điểm một lượt: ?nodes=a,b,c (tối đa 5). */
export default function GrammarReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <Inner id={id} />
    </Suspense>
  );
}

function Inner({ id }: { id: string }) {
  const { t } = useLanguage();
  const nodes = (useSearchParams().get("nodes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <GrammarShell languageId={id} back={{ href: grammarPaths(id).hub(), label: t("All grammar", "Danh sách ngữ pháp") }}>
      {(lang) => <ReviewPlayer languageId={id} langCode={lang.code} nodes={nodes} />}
    </GrammarShell>
  );
}
