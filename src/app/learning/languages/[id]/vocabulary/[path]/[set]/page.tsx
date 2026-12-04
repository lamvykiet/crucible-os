"use client";

import { use } from "react";
import CjkSetView from "@/components/learning/cjk/CjkSetView";

/** Một bộ ~30 từ trong lộ trình. `set` đánh số từ 1 cho dễ đọc trên URL. */
export default function Page({ params }: { params: Promise<{ id: string; path: string; set: string }> }) {
  const { id, path, set } = use(params);
  return (
    <div className="max-w-4xl mx-auto pb-24">
      <CjkSetView languageId={id} pathId={decodeURIComponent(path)} setNumber={Math.max(1, Number(set) || 1)} />
    </div>
  );
}
