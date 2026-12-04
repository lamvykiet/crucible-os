"use client";

import { use } from "react";
import CjkGrammarHome from "@/components/learning/cjk/CjkGrammarHome";

/** Bộ luyện ngữ pháp Trung/Đài/Nhật/Hàn (kiểu VocaPy). */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="max-w-5xl mx-auto pb-24">
      <CjkGrammarHome languageId={id} />
    </div>
  );
}
