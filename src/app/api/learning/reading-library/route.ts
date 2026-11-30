import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { READING_SOURCES } from "@/lib/readingSources";

export const runtime = "nodejs";

/**
 * Kho bài Đọc & dịch: bài mới của các nguồn trong `READING_SOURCES`, đọc RSS/Atom
 * công khai (Next lưu đệm 3 giờ). Không AI, không ghi DB — bấm một bài thì màn
 * Đọc & dịch gửi link đó vào `read-translate` như "dán link bài báo".
 */

const REVALIDATE_SECONDS = 3 * 3600;
const PER_SOURCE = 10;

interface LibraryArticle {
  title: string;
  url: string;
  published: string;
  sourceId: string;
}

const clean = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .trim();

async function sourceArticles(sourceId: string, url: string): Promise<LibraryArticle[]> {
  const res = await fetch(url, {
    headers: { "User-Agent": "CrucibleOS-Reader/1.0 (personal study app)" },
    next: { revalidate: REVALIDATE_SECONDS },
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const atom = xml.includes("<entry>");
  const blocks = xml.split(atom ? "<entry>" : "<item>").slice(1, PER_SOURCE + 1);
  return blocks
    .map((b) => {
      const link = atom
        ? b.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/)?.[1] ?? b.match(/<link[^>]*href="([^"]+)"/)?.[1]
        : b.match(/<link>([\s\S]*?)<\/link>/)?.[1];
      const date = (atom ? b.match(/<published>([^<]+)/)?.[1] ?? b.match(/<updated>([^<]+)/)?.[1] : b.match(/<pubDate>([^<]+)/)?.[1]) ?? "";
      const parsed = Date.parse(date);
      return {
        title: clean(b.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? ""),
        url: clean(link ?? ""),
        published: Number.isNaN(parsed) ? "" : new Date(parsed).toISOString(),
        sourceId,
      };
    })
    .filter((a) => a.title && /^https:\/\//.test(a.url));
}

export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  const results = await Promise.allSettled(READING_SOURCES.map((s) => sourceArticles(s.id, s.url)));
  const articles = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => b.published.localeCompare(a.published));
  return NextResponse.json({ success: true, sources: READING_SOURCES, articles });
}
