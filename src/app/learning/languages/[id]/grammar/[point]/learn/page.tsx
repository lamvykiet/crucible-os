"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import GrammarPlayer, { type PlayerMode } from "@/components/learning/grammar/GrammarPlayer";
import GrammarShell, { decodeParam } from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

const MODES: PlayerMode[] = ["guided", "hint", "hard", "review"];

/** Màn học một điểm: ?mode=guided|hint|hard|review, ?restart=1 để học lại từ đầu. */
export default function GrammarLearnPage({ params }: { params: Promise<{ id: string; point: string }> }) {
  const { id, point } = use(params);
  return (
    <Suspense>
      <Inner id={id} pointId={decodeParam(point)} />
    </Suspense>
  );
}

function Inner({ id, pointId }: { id: string; pointId: string }) {
  const { t } = useLanguage();
  const search = useSearchParams();
  const raw = search.get("mode") as PlayerMode | null;
  const mode: PlayerMode = raw && MODES.includes(raw) ? raw : "guided";
  const restart = search.get("restart") === "1";
  return (
    <GrammarShell languageId={id} back={{ href: grammarPaths(id).point(pointId), label: t("Back to the point", "Về điểm ngữ pháp") }}>
      {(lang) => <GrammarPlayer key={`${mode}:${restart}`} languageId={id} langCode={lang.code} pointId={pointId} mode={mode} restart={restart} />}
    </GrammarShell>
  );
}
