"use client";

import { use } from "react";
import CjkExamTake from "@/components/learning/cjk/CjkExamTake";

/** Một lượt làm đề (đang làm hoặc xem lại kết quả). */
export default function Page({ params }: { params: Promise<{ id: string; attempt: string }> }) {
  const { id, attempt } = use(params);
  return (
    <div className="pb-24">
      <CjkExamTake languageId={id} attemptId={attempt} />
    </div>
  );
}
