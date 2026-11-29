"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PronunciationPractice from "@/components/learning/PronunciationPractice";
import PhonemeCourse from "@/components/learning/PhonemeCourse";
import SkillShell from "@/components/learning/SkillShell";
import { useLanguage } from "@/lib/LanguageContext";

export default function PronunciationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useLanguage();

  // Bài hướng dẫn khác nhau theo thứ tiếng, nên phải biết mã tiếng trước.
  const [langCode, setLangCode] = useState<string | null>(null);
  // Tiếng Anh có thêm khoá 44 âm (mặc định); "chỗ khó" là phần luyện có từ trước.
  const [tab, setTab] = useState<"course" | "spots">("course");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/languages", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        const found = (json?.languages ?? []).find((l: { id: string }) => l.id === id);
        setLangCode(found?.code ?? "en");
      })
      .catch(() => setLangCode("en"));
    return () => controller.abort();
  }, [id]);

  return (
    <div className="max-w-4xl mx-auto pb-24 space-y-6">
      <Link href={`/learning/languages/${id}`} className="c-btn c-btn-tertiary c-btn-sm -ml-3">
        <ArrowLeft size={16} />
        {t("Back to skills", "Về bảng kỹ năng")}
      </Link>
      <h1 className="c-h1">{t("Pronunciation", "Luyện phát âm")}</h1>
      {langCode === "en" && (
        <div className="c-seg">
          <button className={`c-seg-opt ${tab === "course" ? "active" : ""}`} onClick={() => setTab("course")}>
            {t("44-sound course", "Khoá 44 âm")}
          </button>
          <button className={`c-seg-opt ${tab === "spots" ? "active" : ""}`} onClick={() => setTab("spots")}>
            {t("Tricky spots", "Chỗ khó")}
          </button>
        </div>
      )}

      {langCode === "en" && tab === "course" ? (
        <PhonemeCourse languageId={id} />
      ) : langCode ? (
        <SkillShell langCode={langCode} skill="pronunciation">
          <PronunciationPractice languageId={id} />
        </SkillShell>
      ) : (
        <PronunciationPractice languageId={id} />
      )}
    </div>
  );
}
