import type { GrammarCourse, GuidedState } from "@/lib/grammar/course";
import type { PointProgress } from "@/lib/grammar/progressServer";

/** Gọi API ngữ pháp từ trình duyệt — gom một chỗ cho màn chính, trang điểm và màn học. */

export interface PointMeta {
  id: string;
  title: string;
  level: string;
  groupId: string;
  groupTitle: string;
  familyTitle: string;
}

export interface CourseEnvelope {
  point: PointMeta;
  course: GrammarCourse | null;
  guidedState: GuidedState | null;
  weakItems: string[];
  progress: PointProgress;
}

export async function loadCourse(langCode: string, pointId: string, signal?: AbortSignal): Promise<CourseEnvelope> {
  const res = await fetch(`/api/learning/grammar/course?lang=${encodeURIComponent(langCode)}&pointId=${encodeURIComponent(pointId)}`, { signal });
  const json = await res.json();
  if (!json?.success) throw new Error(json?.error || "Không đọc được bài");
  return json as CourseEnvelope;
}

export type Part = "lesson" | "items" | "sets";

/** Soạn một phần còn thiếu của khoá bài. */
export async function buildPart(langCode: string, pointId: string, part: Part, refresh = false) {
  const res = await fetch("/api/learning/grammar/course", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ langCode, pointId, part, refresh }),
  });
  const json = await res.json();
  if (!json?.success) throw new Error(json?.error || "Không soạn được bài");
  return json as { course: GrammarCourse; progress: PointProgress };
}

/** Phần nào còn thiếu cho chế độ học này. */
export function missingParts(c: GrammarCourse | null, needSets: boolean): Part[] {
  const out: Part[] = [];
  if (!c?.cards.length) out.push("lesson");
  if (!c?.items.some((i) => i.id.startsWith("i"))) out.push("items");
  if (needSets && !c?.sets?.hint.length) out.push("sets");
  return out;
}

export type ProgressEvent =
  | { type: "guided-step"; state: GuidedState; restart?: boolean }
  | { type: "guided-done"; pct: number }
  | { type: "set-done"; set: "hint" | "hard" | "review"; pct: number; partial: boolean; items: { id: string; ok: boolean }[] }
  | { type: "known"; on: boolean }
  | { type: "doc-read" };

export interface ProgressReply {
  progress: PointProgress;
  rungBefore: number;
  rungAfter: number;
}

export async function postProgress(langCode: string, pointId: string, event: ProgressEvent): Promise<ProgressReply | null> {
  try {
    const res = await fetch("/api/learning/grammar/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ langCode, pointId, event }),
      keepalive: true,
    });
    const json = await res.json();
    return json?.success ? (json as ProgressReply) : null;
  } catch {
    return null;
  }
}

/** Gửi lúc rời trang (đóng tab, chuyển app) — fetch thường có thể bị huỷ giữa chừng. */
export function beaconProgress(langCode: string, pointId: string, event: ProgressEvent) {
  const body = JSON.stringify({ langCode, pointId, event });
  if (typeof navigator !== "undefined" && navigator.sendBeacon) {
    navigator.sendBeacon("/api/learning/grammar/progress", new Blob([body], { type: "text/plain" }));
  } else {
    void postProgress(langCode, pointId, event);
  }
}

export const todayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
