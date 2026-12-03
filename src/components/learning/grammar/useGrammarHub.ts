"use client";

import { useEffect, useMemo, useState } from "react";
import type { GrammarFamily } from "@/lib/grammar/types";
import type { PointProgress } from "@/lib/grammar/progressServer";

export interface HubData {
  families: GrammarFamily[];
  levels: string[];
  scale: string | null;
  order: string[];
  progress: Record<string, PointProgress>;
  samples: Record<string, string>;
  userLevel: string | null;
  bookFamilyIds: string[];
}

export interface PointInfo {
  id: string;
  title: string;
  level: string;
  groupId: string;
  groupTitle: string;
  familyId: string;
  familyTitle: string;
}

/** Đường dẫn các màn ngữ pháp của một thứ tiếng. */
export function grammarPaths(languageId: string) {
  const base = `/learning/languages/${languageId}/grammar`;
  const p = (id: string) => `${base}/${encodeURIComponent(id)}`;
  return {
    hub: (tab?: "path" | "core") => (tab === "core" ? `${base}?tab=core` : base),
    point: p,
    learn: (id: string, mode: "guided" | "hint" | "hard" | "review", restart = false) =>
      `${p(id)}/learn?mode=${mode}${restart ? "&restart=1" : ""}`,
    review: (ids: string[]) => `${base}/review?nodes=${ids.map(encodeURIComponent).join(",")}`,
    topic: (topicId: string, node?: string) => `${base}/topic/${encodeURIComponent(topicId)}${node ? `?node=${encodeURIComponent(node)}` : ""}`,
    topicLearn: (topicId: string) => `${base}/topic/${encodeURIComponent(topicId)}/learn`,
  };
}

/** Khung + tiến độ của cả thứ tiếng — dùng cho trang chính, trang điểm, màn học. */
export function useGrammarHub(langCode: string | null, languageId: string, reloadKey = 0) {
  const [data, setData] = useState<HubData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const key = `${langCode}:${reloadKey}`;

  useEffect(() => {
    if (!langCode) return;
    const controller = new AbortController();
    fetch(`/api/learning/grammar?lang=${encodeURIComponent(langCode)}&languageId=${encodeURIComponent(languageId)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không đọc được chương trình");
        setData({
          families: json.families ?? [],
          levels: json.levels ?? [],
          scale: json.scale ?? null,
          order: json.order ?? [],
          progress: json.progress ?? {},
          samples: json.samples ?? {},
          userLevel: json.userLevel ?? null,
          bookFamilyIds: json.bookFamilyIds ?? [],
        });
        setError(null);
      })
      .catch((e) => e.name !== "AbortError" && setError(e.message))
      .finally(() => !controller.signal.aborted && setLoadedKey(key));
    return () => controller.abort();
  }, [langCode, languageId, key]);

  const points = useMemo(() => {
    const m = new Map<string, PointInfo>();
    for (const f of data?.families ?? []) {
      for (const g of f.groups) {
        for (const p of g.points) {
          m.set(p.id, { id: p.id, title: p.title, level: p.level, groupId: g.id, groupTitle: g.title, familyId: f.id, familyTitle: f.title });
        }
      }
    }
    return m;
  }, [data]);

  return { data, points, error, loading: loadedKey !== key };
}

export const rungOfPoint = (data: HubData | null, id: string) => data?.progress[id]?.rung ?? 0;
