"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import CjkPlay from "@/components/learning/cjk/CjkPlay";

/** Phần chơi: `?deck=<id>` luyện một bộ, `?review=1` ôn mọi thẻ tới hạn của thứ tiếng. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <Inner id={id} />
    </Suspense>
  );
}

function Inner({ id }: { id: string }) {
  const search = useSearchParams();
  const deck = search.get("deck");
  const review = search.get("review") === "1" || !deck;
  return (
    <div className="pb-24">
      <CjkPlay languageId={id} deckId={deck} review={review} />
    </div>
  );
}
