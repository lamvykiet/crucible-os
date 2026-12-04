"use client";

import { use } from "react";
import CjkExamHome from "@/components/learning/cjk/CjkExamHome";

/** Luyện đề HSK / TOCFL / JLPT / TOPIK. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="max-w-5xl mx-auto pb-24">
      <CjkExamHome languageId={id} />
    </div>
  );
}
