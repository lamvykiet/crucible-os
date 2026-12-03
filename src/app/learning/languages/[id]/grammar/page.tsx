"use client";

import { Suspense, use, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import GrammarHub from "@/components/learning/grammar/GrammarHub";
import GrammarShell from "@/components/learning/grammar/GrammarShell";
import { grammarPaths } from "@/components/learning/grammar/useGrammarHub";
import { useLanguage } from "@/lib/LanguageContext";

/**
 * Ngữ pháp của một thứ tiếng — trang chính (theo lộ trình / cốt lõi).
 *
 * `?point=` (link cũ từ Lộ trình) chuyển thẳng sang trang của điểm đó.
 * `?tab=core` mở tab Ngữ pháp cốt lõi.
 */
export default function GrammarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <GrammarPageInner id={id} />
    </Suspense>
  );
}

function GrammarPageInner({ id }: { id: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const search = useSearchParams();
  const pointParam = search.get("point");
  const fromPath = search.get("from") === "path";

  useEffect(() => {
    if (pointParam) router.replace(grammarPaths(id).point(pointParam));
  }, [pointParam, id, router]);

  if (pointParam) return null;

  return (
    <GrammarShell
      languageId={id}
      back={fromPath ? { href: `/learning/languages/${id}/path`, label: t("Back to the path", "Về lộ trình") } : { href: `/learning/languages/${id}`, label: t("Back to skills", "Về bảng kỹ năng") }}
      title={(lang) => t(`${lang.name} grammar`, `Ngữ pháp ${lang.name}`)}
    >
      {(lang) => <GrammarHub languageId={id} langCode={lang.code} initialTab={search.get("tab") === "core" ? "core" : "path"} />}
    </GrammarShell>
  );
}
