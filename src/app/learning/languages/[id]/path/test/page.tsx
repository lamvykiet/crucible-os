"use client";

import { use } from "react";
import LanguagePage from "@/components/learning/LanguagePage";
import LevelTest from "@/components/learning/path/LevelTest";

export default function LevelTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ level?: string }>;
}) {
  const { id } = use(params);
  // ?level=B2 → thi vượt cấp B2 (máy chủ kiểm cấp hợp lệ).
  const { level } = use(searchParams);
  return (
    <LanguagePage
      id={id}
      title={["Level-up test", "Kiểm tra lên cấp"]}
      backHref={`/learning/languages/${id}/path`}
      backLabel={["Back to the path", "Về lộ trình"]}
    >
      {(lang) => <LevelTest languageId={lang.id} level={level} />}
    </LanguagePage>
  );
}
