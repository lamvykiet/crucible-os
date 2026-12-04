"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { candidates, loadIme, normKey, FULL_WIDTH, PAGE, type ImeCode, type ImeDict, type Candidate } from "@/lib/cjk/pinyinIme";

const PREF_KEY = "crucible.pinyinIme";

/** Mặc định bật trên máy có chuột/bàn phím; điện thoại đã có bàn phím tiếng Trung riêng. */
function initialOn() {
  if (typeof window === "undefined") return false;
  const saved = window.localStorage?.getItem(PREF_KEY);
  if (saved === "on" || saved === "off") return saved === "on";
  return window.matchMedia?.("(pointer: fine)").matches ?? false;
}

interface Props {
  code: ImeCode;
  value: string;
  onChange: (v: string) => void;
  /** Enter khi không còn chữ đang gõ dở. */
  onEnter?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  lang?: string;
}

/**
 * Ô nhập có bộ gõ pinyin (kiểu VocaPy): gõ chữ Latin → hộp ứng viên 5 chữ/trang,
 * phím 1–5 hoặc dấu cách chọn, Tab / mũi tên sang trang, Esc bỏ, Enter giữ nguyên chữ
 * Latin. Nút 中/A bật tắt (nhớ lựa chọn). Bộ gõ của hệ điều hành đang chạy thì nhường.
 * zh-TW cho ra chữ phồn thể.
 */
export default function PinyinInput({ code, value, onChange, onEnter, disabled, autoFocus, placeholder, className = "", style, lang }: Props) {
  const { t } = useLanguage();
  const [on, setOn] = useState(initialOn);
  const [dict, setDict] = useState<ImeDict | null>(null);
  const [composing, setComposing] = useState("");
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!on || dict) return;
    let alive = true;
    loadIme(code)
      .then((d) => alive && setDict(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [on, dict, code]);

  const list: Candidate[] = useMemo(() => (dict && composing ? candidates(dict, composing) : []), [dict, composing]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);

  const toggle = () => {
    const next = !on;
    setOn(next);
    window.localStorage?.setItem(PREF_KEY, next ? "on" : "off");
    if (!next && composing) {
      onChange(value + composing);
      setComposing("");
    }
    ref.current?.focus();
  };

  const pick = (c: Candidate) => {
    onChange(value + c.text);
    setComposing(composing.slice(c.consumed));
    setPage(0);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (!on || !dict) {
      if (k === "Enter" && onEnter) {
        e.preventDefault();
        onEnter();
      }
      return;
    }
    if (/^[a-z]$/.test(k) || (composing && (k === "'" || /^[A-Z]$/.test(k)))) {
      e.preventDefault();
      setComposing(composing + k.toLowerCase());
      setPage(0);
      return;
    }
    if (!composing) {
      if (FULL_WIDTH[k]) {
        e.preventDefault();
        onChange(value + FULL_WIDTH[k]);
      } else if (k === "Enter" && onEnter) {
        e.preventDefault();
        onEnter();
      }
      return;
    }
    // Đang gõ dở.
    if (/^[1-5]$/.test(k)) {
      e.preventDefault();
      const c = shown[Number(k) - 1];
      if (c) pick(c);
    } else if (k === " ") {
      e.preventDefault();
      if (shown[0]) pick(shown[0]);
      else {
        onChange(value + composing);
        setComposing("");
      }
    } else if (k === "Backspace") {
      e.preventDefault();
      setComposing(composing.slice(0, -1));
      setPage(0);
    } else if (k === "Enter") {
      e.preventDefault();
      onChange(value + composing);
      setComposing("");
    } else if (k === "Escape") {
      e.preventDefault();
      setComposing("");
    } else if ((k === "Tab" && !e.shiftKey) || k === "ArrowDown" || k === "ArrowRight" || k === "=" || k === "]") {
      e.preventDefault();
      setPage((p) => Math.min(pages - 1, p + 1));
    } else if ((k === "Tab" && e.shiftKey) || k === "ArrowUp" || k === "ArrowLeft" || k === "-" || k === "[") {
      e.preventDefault();
      setPage((p) => Math.max(0, p - 1));
    } else if (FULL_WIDTH[k]) {
      e.preventDefault();
      onChange(value + (shown[0]?.text ?? composing) + FULL_WIDTH[k]);
      setComposing(shown[0] ? composing.slice(shown[0].consumed) : "");
    }
  };

  return (
    <div className="relative">
      <input
        ref={ref}
        value={value + composing}
        onChange={(e) => {
          // Dán, xoá bằng chuột…: bỏ phần đang gõ dở nếu nó không còn nằm ở cuối.
          const v = e.target.value;
          if (composing && v.endsWith(composing)) onChange(v.slice(0, -composing.length));
          else {
            setComposing("");
            onChange(v);
          }
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (composing) {
            onChange(value + composing);
            setComposing("");
          }
        }}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className={`${className} pr-12`}
        style={style}
        lang={lang}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        disabled={disabled}
        title={on ? t("Built-in pinyin keyboard on — click to type Latin", "Bộ gõ pinyin đang bật — bấm để gõ chữ Latin") : t("Turn on the built-in pinyin keyboard", "Bật bộ gõ pinyin có sẵn")}
        className={`absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-sm font-medium ${on ? "bg-[var(--glass-pill)]" : "text-[var(--color-text-faint)]"}`}
      >
        {on ? (code === "cmn-TW" ? "繁" : "中") : "A"}
      </button>
      {on && composing && (
        <div className="absolute left-0 top-full mt-2 z-30 min-w-64 rounded-2xl bg-[var(--glass-solid)] shadow-xl p-2 space-y-1">
          <p className="px-2 text-sm text-[var(--color-text-muted)] tracking-wide">{composing}</p>
          {failed ? (
            <p className="px-2 c-help">{t("Could not load the pinyin dictionary.", "Không tải được từ điển pinyin.")}</p>
          ) : !dict ? (
            <p className="px-2 c-help">…</p>
          ) : shown.length ? (
            <div className="flex items-center gap-1 flex-wrap">
              {shown.map((c, i) => (
                <button
                  key={c.text}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(c)}
                  className={`px-2 py-1 rounded-xl text-lg hover:bg-[var(--color-surface-2)] ${i === 0 ? "bg-[var(--color-surface-2)]" : ""}`}
                  lang={lang}
                >
                  <span className="text-xs text-[var(--color-text-faint)] mr-1">{i + 1}</span>
                  {c.text}
                </button>
              ))}
              {pages > 1 && (
                <span className="ml-auto flex items-center">
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="p-1 disabled:opacity-30" aria-label={t("Previous", "Trang trước")}><ChevronLeft size={16} /></button>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1} className="p-1 disabled:opacity-30" aria-label={t("Next", "Trang sau")}><ChevronRight size={16} /></button>
                </span>
              )}
            </div>
          ) : (
            <p className="px-2 c-help">{t("No match — Enter keeps the letters.", "Không có chữ khớp — Enter để giữ chữ Latin.")}</p>
          )}
          {normKey(composing) && <p className="px-2 text-[11px] text-[var(--color-text-faint)]">1–5 · {t("Space picks · Tab next page · Esc cancels", "Cách chọn · Tab trang sau · Esc bỏ")}</p>}
        </div>
      )}
    </div>
  );
}
