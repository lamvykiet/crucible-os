"use client";

import { use } from "react";
import CjkGrammarPlay from "@/components/learning/cjk/CjkGrammarPlay";

/** Làm một bộ luyện. `set` đánh số từ 1. Đổi bộ thì dựng lại từ đầu (key). */
export default function Page({ params }: { params: Promise<{ id: string; point: string; set: string }> }) {
  const { id, point, set } = use(params);
  const n = Math.max(1, Number(set) || 1);
  return (
    <div className="max-w-3xl mx-auto pb-24">
      <CjkGrammarPlay key={`${point}:${n}`} languageId={id} pointId={decodeURIComponent(point)} setNumber={n} />
    </div>
  );
}
