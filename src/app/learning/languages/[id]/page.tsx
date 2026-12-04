"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Music2, PenLine, ClipboardCheck, ArrowRight } from "lucide-react";
import DeckManager from "@/components/learning/DeckManager";
import SkillsBoard from "@/components/learning/SkillsBoard";
import TodayHub from "@/components/learning/TodayHub";
import MistakeBookLink from "@/components/learning/MistakeBookLink";
import EnglishHome from "@/components/learning/english/EnglishHome";
import CjkQuickLinks from "@/components/learning/cjk/CjkQuickLinks";
import { isCjk } from "@/lib/cjk/codes";
import { useLanguage } from "@/lib/LanguageContext";
import {
  presetByCode, READING_LABEL, needsWritingPractice,
  type PhoneticSystem, type Script,
} from "@/lib/languagePresets";

interface LanguageRow {
  id: string;
  code: string;
  name: string;
  nativeName: string | null;
  script: Script;
  phoneticSystem: PhoneticSystem;
  hasTones: boolean;
  toneCount: number;
  levelScale: string;
  streak?: number;
}

/**
 * Một thứ tiếng: bộ thẻ và lộ trình của nó.
 *
 * Các mức cấp độ lấy từ mẫu theo mã ngôn ngữ (CEFR cho Anh/Pháp, HSK cho Quan
 * Thoại, TOPIK cho Hàn) — thang nào đúng với thứ tiếng đó, không dùng chung
 * một thang cho tất cả.
 */
export default function LanguagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useLanguage();

  const [lang, setLang] = useState<LanguageRow | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/learning/languages", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        const found = (json?.languages ?? []).find((l: LanguageRow) => l.id === id);
        if (found) setLang(found);
        else setNotFound(true);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setNotFound(true);
      });

    return () => controller.abort();
  }, [id]);

  if (notFound) {
    return (
      <div className="max-w-7xl mx-auto py-20 text-center space-y-4">
        <h1 className="c-h3 text-[var(--color-text-muted)]">
          {t("Language not found", "Không tìm thấy thứ tiếng này")}
        </h1>
        <Link href="/learning/languages" className="c-btn c-btn-secondary c-btn-sm">
          {t("Back to languages", "Về danh sách ngôn ngữ")}
        </Link>
      </div>
    );
  }

  if (!lang) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-[var(--color-text-muted)]">
        <Loader2 size={22} className="animate-spin" />
      </div>
    );
  }

  const levels = presetByCode(lang.code)?.levels ?? [];
  const reading = READING_LABEL[lang.phoneticSystem];

  // Tiếng Anh: trang theo mẫu AIO dựng bằng kính (hero + kế hoạch hôm nay, bảy thẻ chế độ
  // học, kỹ năng thi IELTS). Phần còn lại của trang cũ (kỹ năng luyện thêm, thi thử,
  // thư mục bộ thẻ) nằm bên dưới để không mất lối vào nào.
  if (lang.code === "en") {
    return (
      <div className="max-w-7xl mx-auto pb-24">
        <EnglishHome languageId={lang.id} streak={lang.streak ?? 0} name={lang.name} />
        <div className="ln">
          <section className="ln-sec" aria-labelledby="lnMore">
            <div className="ln-card ln-sh">
              <h2 id="lnMore">{t("More practice", "Luyện thêm")}</h2>
              <p>
                {t(
                  "Dictation, collocations, books, pronunciation — and a full mock test on the clock.",
                  "Chép chính tả, cụm từ đi cùng nhau, sách, phát âm — và thi thử đủ bốn phần có bấm giờ."
                )}
              </p>
            </div>
            <div className="ln-more">
              <SkillsBoard
                languageId={lang.id}
                heading={false}
                exclude={["vocabulary", "grammar", "typing", "listening", "reading", "writing", "speaking"]}
              />
              <Link href={`/learning/languages/${lang.id}/mock-exam`} className="ln-card ln-test">
                <span className="ln-ico" style={{ width: 56, height: 56, borderRadius: 16, color: "var(--lw)" }}>
                  <ClipboardCheck style={{ width: 28, height: 28 }} />
                </span>
                <div className="tx">
                  <h3>{t("Mock test", "Thi thử")}</h3>
                  <p>
                    {t(
                      "All four sections in order, on the clock, with a band estimate at the end.",
                      "Đủ bốn phần theo đúng thứ tự, có bấm giờ, và ước lượng band ở cuối."
                    )}
                  </p>
                </div>
                <span className="ln-btn ghost">{t("Start", "Làm bài")}</span>
              </Link>
            </div>
          </section>
        </div>
        <div className="ln-sec">
          <DeckManager languageId={lang.id} levels={levels} />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-8">
      <Link href="/learning/languages" className="c-btn c-btn-tertiary c-btn-sm -ml-3">
        <ArrowLeft size={16} />
        {t("Languages", "Ngôn ngữ")}
      </Link>

      <header className="space-y-3">
        <h1 className="c-h1">{lang.name}</h1>
        <div className="flex flex-wrap gap-2">
          {lang.nativeName && <span className="c-chip c-chip-outline">{lang.nativeName}</span>}
          <span className="c-chip c-chip-outline">{reading.vi}</span>
          {lang.hasTones && (
            <span className="c-chip c-chip-warning inline-flex items-center gap-1">
              <Music2 size={11} />
              {lang.toneCount} {t("tones", "thanh điệu")}
            </span>
          )}
          {needsWritingPractice(lang.script) && (
            <span className="c-chip c-chip-outline inline-flex items-center gap-1">
              <PenLine size={11} />
              {t("writing practice", "luyện viết chữ")}
            </span>
          )}
          <span className="c-chip c-chip-outline">{lang.levelScale}</span>
        </div>
      </header>

      {/* Kỹ năng đứng trước bộ thẻ: bộ thẻ là một phần của kỹ năng từ vựng,
          không phải toàn bộ việc học một thứ tiếng. */}
      {/* Hàng chức năng kiểu trang chủ AIO đứng đầu: Lộ trình là lối vào chính,
          bảng kỹ năng bên dưới để thấy kỹ năng nào đang bị bỏ quên. */}
      {isCjk(lang.code) && <CjkQuickLinks languageId={lang.id} code={lang.code} />}

      <TodayHub languageId={lang.id} />

      <SkillsBoard languageId={lang.id} />

      {/* Thi thử đứng riêng, không nằm trong bảng kỹ năng: nó không phải một kỹ
          năng để luyện mà là một phép đo, và nó ngốn gần ba tiếng liền. */}
      {/* Thi thử hiện chỉ có đề IELTS — ẩn ở Trung/Đài/Nhật/Hàn để khỏi mở ra đề tiếng Anh. */}
      {!isCjk(lang.code) && (
      <Link
        href={`/learning/languages/${lang.id}/mock-exam`}
        className="c-card c-elev-md p-6 flex items-center gap-4 hover:border-[var(--color-primary)] transition-colors"
      >
        <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary)] text-white grid place-content-center flex-none">
          <ClipboardCheck size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="c-h4">{t("Mock test", "Thi thử")}</p>
          <p className="c-help">
            {t(
              "All four sections in order, on the clock, with a band estimate at the end.",
              "Đủ bốn phần theo đúng thứ tự, có bấm giờ, và ước lượng band ở cuối."
            )}
          </p>
        </div>
        <ArrowRight size={18} className="flex-none text-[var(--color-text-faint)]" />
      </Link>
      )}

      <MistakeBookLink languageId={lang.id} />

      <DeckManager languageId={lang.id} levels={levels} />
    </div>
  );
}
