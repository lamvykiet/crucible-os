"use client";

import { use } from "react";
import LanguagePage from "@/components/learning/LanguagePage";
import SentencePractice from "@/components/learning/sentences/SentencePractice";
import SkillShell from "@/components/learning/SkillShell";

export default function TypingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <LanguagePage id={id} title={null} here={["Sentence typing", "Gõ câu"]}>
      {(lang) => (
        <SkillShell langCode={lang.code} skill="typing">
          <SentencePractice languageId={lang.id} langCode={lang.code} mode="typing" />
        </SkillShell>
      )}
    </LanguagePage>
  );
}
