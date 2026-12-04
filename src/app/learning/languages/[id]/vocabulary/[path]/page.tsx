"use client";

import { use } from "react";
import CjkPathView from "@/components/learning/cjk/CjkPathView";

/** Một lộ trình của kho từ Trung / Đài / Nhật / Hàn (HSK 1, JLPT N5…). */
export default function Page({ params }: { params: Promise<{ id: string; path: string }> }) {
  const { id, path } = use(params);
  return (
    <div className="max-w-6xl mx-auto pb-24">
      <CjkPathView languageId={id} pathId={decodeURIComponent(path)} />
    </div>
  );
}
