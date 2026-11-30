"use client";

import { displayTokens } from "@/lib/sentences/types";

/** Một chữ đã chú thích — khớp `AnnotatedToken` của `POST /api/learning/sentences/annotate`. */
export interface Annotation {
  text: string;
  ipa: string;
  pos: string;
  posVi: string;
  posEn: string;
}

interface Group {
  start: number; // chỉ số chữ đầu
  end: number; // chỉ số chữ cuối + 1
  head: number; // chữ quyết định màu và nhãn từ loại
}

const CLEAN = (w: string) => w.toLowerCase().replace(/[^\p{L}']/gu, "");
const TO_PAIRS = new Set(["used", "going", "have", "has", "had", "ought", "supposed", "able"]);

/**
 * Gộp chữ liền kề thành MỘT chip: mạo từ/hạn định từ + (tính từ…) + danh từ ("the beach"),
 * và "used to / going to / have to…". Việc của giao diện, không đụng tới việc chấm
 * (chấm vẫn theo từng chữ qua `revealedCount`).
 */
function groupTokens(words: string[], ann: Annotation[] | null): Group[] {
  const out: Group[] = [];
  let i = 0;
  while (i < words.length) {
    const a = ann?.[i];
    const w = CLEAN(words[i]);
    if (TO_PAIRS.has(w) && i + 1 < words.length && CLEAN(words[i + 1]) === "to" && /^(used|going|ought|supposed|able)$/.test(w)) {
      out.push({ start: i, end: i + 2, head: i });
      i += 2;
    } else if (a && (a.pos === "art" || a.pos === "det") && ann) {
      let j = i + 1;
      while (j < words.length && ann[j]?.pos === "adj") j++;
      if (j < words.length && ann[j]?.pos === "n") {
        out.push({ start: i, end: j + 1, head: j });
        i = j + 1;
      } else {
        out.push({ start: i, end: i + 1, head: i });
        i += 1;
      }
    } else {
      out.push({ start: i, end: i + 1, head: i });
      i += 1;
    }
  }
  return out;
}

/** Từ loại → một trong năm màu của bảng (đại từ tím, động từ Wine, trạng/tính từ Clay, giới từ Gingerbread, danh từ Pine). */
function toneOf(pos: string | undefined): string {
  switch (pos) {
    case "pron": return "pron";
    case "v": case "aux": case "modal": return "verb";
    case "adv": case "adj": return "adv";
    case "n": return "noun";
    case "prep": case "conj": case "art": case "det": case "part": case "num": case "interj": return "prep";
    default: return "neutral";
  }
}

/**
 * Dải chip từ của màn Gõ câu (demo `.ln-words`): IPA trên, chữ trong chip màu theo từ
 * loại, nhãn từ loại dưới. Gõ đúng tới đâu, chip lật ra tới đó; chưa lật thì chip trơn
 * với dấu chấm (không lộ chữ). Chưa có chú thích (đang tải, hoặc không phải tiếng
 * Anh) thì chip lật ra với màu trung tính, không IPA/nhãn — không bịa.
 */
export default function WordChips({
  text,
  revealed,
  revealAll = false,
  marks,
  typed = Infinity,
  annotations,
}: {
  text: string;
  revealed: number;
  revealAll?: boolean;
  marks?: boolean[];
  /** Số chữ người học đã gõ ở lần Gửi sai: chỉ chữ ĐÃ gõ mà sai mới bị tô — chữ chưa gõ vẫn giấu. */
  typed?: number;
  annotations: Annotation[] | null;
}) {
  const words = displayTokens(text);
  const ann = annotations && annotations.length === words.length ? annotations : null;
  const groups = groupTokens(words, ann);

  return (
    <div className="ln-words" aria-label="answer slots">
      {groups.map((g) => {
        const label = words.slice(g.start, g.end).join(" ");
        const wrong = marks?.slice(g.start, Math.min(g.end, typed)).some((m) => m === false) ?? false;
        const open = revealAll || g.end <= revealed;
        const show = open || wrong;
        const ipa = ann ? ann.slice(g.start, g.end).map((x) => x.ipa).filter(Boolean).join(" ") : "";
        const head = ann?.[g.head];
        const tone = toneOf(head?.pos);
        const dots = "•".repeat(Math.min(label.replace(/[^\p{L}\p{N}']/gu, "").length || 1, 12));
        return (
          <div key={`${g.start}-${label}`} className={`ln-w ${tone} ${show ? "" : "shut"}`}>
            <span className="ipa">{show ? ipa || " " : " "}</span>
            <span className={`wd ${show ? "" : "hid"} ${wrong && !open ? "bad" : ""}`}>{show ? label : dots}</span>
            <span className="pos" style={head?.posVi ? undefined : { visibility: "hidden" }}>{head?.posVi || " "}</span>
          </div>
        );
      })}
    </div>
  );
}
