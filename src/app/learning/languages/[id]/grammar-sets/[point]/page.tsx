"use client";

import { use } from "react";
import CjkGrammarPoint from "@/components/learning/cjk/CjkGrammarPoint";

/** Một điểm ngữ pháp: các bộ 10 câu và điểm tốt nhất. */
export default function Page({ params }: { params: Promise<{ id: string; point: string }> }) {
  const { id, point } = use(params);
  return (
    <div className="max-w-4xl mx-auto pb-24">
      <CjkGrammarPoint languageId={id} pointId={decodeURIComponent(point)} />
    </div>
  );
}
