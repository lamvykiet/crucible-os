"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft, Check, Eye, EyeOff, Lightbulb, Mic, MicOff, Volume2, Gauge, AlertCircle,
} from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak, stopSpeaking, speechSupported } from "@/lib/speech";
import { listenOnce, speechInputSupported } from "@/lib/speechInput";
import {
  revealedCount, hintNext, sameSentence, markWords, displayTokens, typingSteps,
  type TypingLevel,
} from "@/lib/sentences/types";
import { postResult, type PracticeSentence, type SentenceOutcome } from "./shared";
import WordChips, { type Annotation } from "./WordChips";

export type TypingMode = "meaning" | "listen" | "speak";

const KIND_LABEL = {
  key: ["Key word", "Từ khoá"],
  chunk: ["Phrase", "Cụm"],
  sentence: ["Whole sentence", "Cả câu"],
} as const;

/**
 * Gõ câu — học theo mục "Gõ câu" của aioenglish.com.
 *
 * Một câu đi qua nhiều bậc: từ khoá → từng cụm → cả câu (bậc Cơ bản). Đi từ
 * nhỏ lên lớn để tới lúc gõ cả câu thì các mảnh đã nằm sẵn trong tay. Ba cách:
 * nhìn nghĩa rồi gõ; nghe rồi gõ (nghĩa giấu đi); nghe rồi nói lại.
 */
export default function TypingRunner({
  languageId,
  code,
  sentences,
  mode,
  level,
  onFinish,
  onExit,
  title,
  levelTag,
}: {
  languageId: string;
  code: string;
  sentences: PracticeSentence[];
  mode: TypingMode;
  level: TypingLevel;
  onFinish: (outcomes: SentenceOutcome[]) => void;
  onExit: () => void;
  /** Tên bộ câu / điểm ngữ pháp, hiện ở đầu thẻ ("Gõ câu · Used to"). */
  title?: string;
  /** Cấp của bộ ("A2"), hiện ở góc thẻ. */
  levelTag?: string;
}) {
  const { t } = useLanguage();
  const canHear = speechSupported();
  const canSpeak = speechInputSupported();
  // Nghe & nói mà máy không nhận giọng được thì lùi về nghe rồi gõ.
  const effectiveMode: TypingMode = mode === "speak" && !canSpeak ? "listen" : mode;

  const [at, setAt] = useState(0);
  const [step, setStep] = useState(0);
  const [input, setInput] = useState("");
  const [stepShown, setStepShown] = useState(false);
  const [showMeaning, setShowMeaning] = useState(effectiveMode === "meaning");
  const [marks, setMarks] = useState<boolean[] | undefined>();
  const [stepOk, setStepOk] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  // Số lần bấm Gửi mà sai ở câu này, và đã xin gợi ý / xem đáp án chưa (khi đó câu vào Sổ lỗi sai).
  const [wrongs, setWrongs] = useState(0);
  const [helped, setHelped] = useState(false);
  const [typedAtCheck, setTypedAtCheck] = useState("");
  // IPA + từ loại của chip từ: chỉ có cho tiếng Anh (`POST /api/learning/sentences/annotate`).
  const [ann, setAnn] = useState<Record<string, Annotation[]>>({});
  const asked = useRef<Set<string>>(new Set());

  // Theo dõi cả câu (mọi bậc gộp lại) để ghi kết quả một lần.
  const hintsRef = useRef(0);
  const shownRef = useRef(false);
  const outcomes = useRef<SentenceOutcome[]>([]);
  const stopMic = useRef<(() => void) | null>(null);
  // Chặn qua bậc hai lần (vừa gõ trọn vừa bấm Enter cùng lúc).
  const acceptedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const s = sentences[at];
  const steps = useMemo(() => typingSteps(s, level), [s, level]);
  const cur = steps[step];
  const total = displayTokens(cur.en).length;
  const revealed = revealedCount(input, cur.en);
  const isLastSentence = at === sentences.length - 1;

  const play = useCallback((rate = 1) => { if (canHear) speak(cur.en, code, rate); }, [canHear, cur.en, code]);

  // Chú thích chip từ cho câu hiện tại và câu kế (mọi bậc của chúng) — một lượt gọi, không AI.
  useEffect(() => {
    if (code !== "en") return;
    const texts: string[] = [];
    for (const sent of sentences.slice(at, at + 2)) {
      for (const x of typingSteps(sent, level)) if (!asked.current.has(x.en) && !texts.includes(x.en)) texts.push(x.en);
    }
    if (!texts.length) return;
    const batch = texts.slice(0, 20);
    batch.forEach((x) => asked.current.add(x));
    fetch("/api/learning/sentences/annotate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: batch }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (!json?.success) throw new Error("annotate");
        setAnn((prev) => {
          const next = { ...prev };
          batch.forEach((x, i) => { next[x] = json.annotations[i]; });
          return next;
        });
      })
      .catch(() => batch.forEach((x) => asked.current.delete(x)));
  }, [at, sentences, level, code]);

  // Chế độ nghe: mỗi bậc mới tự đọc lên.
  useEffect(() => {
    if (effectiveMode !== "meaning") play();
    return () => stopSpeaking();
  }, [at, step, effectiveMode, play]);

  const advance = useCallback(() => {
    acceptedRef.current = false;
    setInput("");
    setMarks(undefined);
    setStepOk(false);
    setStepShown(false);
    setMicError(null);
    if (step < steps.length - 1) {
      setStep((x) => x + 1);
    } else {
      const perfect = !shownRef.current;
      const hints = hintsRef.current;
      outcomes.current.push({ sentence: s, perfect, clean: perfect && hints === 0, hints });
      void postResult({
        languageId, mode: "typing", sentence: s, perfect, hints, typed: "", sessionEnd: isLastSentence,
      });
      if (isLastSentence) {
        onFinish(outcomes.current);
        return;
      }
      hintsRef.current = 0;
      shownRef.current = false;
      setWrongs(0);
      setHelped(false);
      setAt((x) => x + 1);
      setStep(0);
      setShowMeaning(effectiveMode === "meaning");
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [step, steps.length, s, languageId, isLastSentence, onFinish, effectiveMode]);

  const accept = useCallback(() => {
    if (acceptedRef.current) return;
    acceptedRef.current = true;
    setStepOk(true);
    setMarks(undefined);
    // Nhìn nghĩa thì đọc lên khi đúng để tai nghe lại cái tay vừa gõ.
    if (effectiveMode === "meaning") play();
    window.setTimeout(advance, cur.kind === "sentence" ? 900 : 500);
  }, [advance, effectiveMode, play, cur.kind]);

  // Gõ trọn mọi ô là qua bậc.
  useEffect(() => {
    if (!stepOk && total > 0 && revealed === total) accept();
  }, [revealed, total, stepOk, accept]);

  const check = (value = input) => {
    if (!value.trim() || stepOk) return;
    if (sameSentence(value, cur.en)) accept();
    else {
      setMarks(markWords(value, cur.en).map((m) => m.ok));
      setTypedAtCheck(value);
      setWrongs((n) => n + 1);
    }
  };

  const hint = () => {
    if (stepOk) return;
    setInput((v) => hintNext(v, cur.en));
    hintsRef.current += 1;
    setHelped(true);
    setMarks(undefined);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const reveal = () => {
    setStepShown(true);
    shownRef.current = true;
    setHelped(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const toggleMic = () => {
    if (listening) {
      stopMic.current?.();
      return;
    }
    setMicError(null);
    setInput("");
    setListening(true);
    stopMic.current = listenOnce(code, {
      onText: (text, final) => {
        setInput(text);
        if (final) check(text);
      },
      onEnd: () => setListening(false),
      onError: (msg) => setMicError(msg),
    });
  };

  useEffect(() => () => stopMic.current?.(), []);


  // Chữ sai đầu tiên của lần Gửi gần nhất, nói bằng tiếng Việt.
  let fix: string | null = null;
  if (marks && !stepOk) {
    const refWords = displayTokens(cur.en);
    const got = displayTokens(typedAtCheck);
    const i = marks.findIndex((m) => m === false);
    if (i >= 0) {
      fix = i < got.length
        ? t(
            `Word ${i + 1} is not right: you typed “${got[i]}”, the answer is “${refWords[i]}”.`,
            `Chữ thứ ${i + 1} chưa đúng: bạn gõ “${got[i]}”, đáp án là “${refWords[i]}”.`
          )
        : t(
            `The sentence stops early. Next word: “${refWords[got.length] ?? ""}”.`,
            `Câu còn thiếu từ chữ thứ ${got.length + 1}: “${refWords[got.length] ?? ""}”.`
          );
    }
  }

  const hintText =
    effectiveMode === "speak"
      ? t("Listen, then say it back.", "Nghe rồi nói lại.")
      : effectiveMode === "listen"
        ? t("Listen, then type what you hear.", "Nghe rồi gõ lại điều nghe được.")
        : cur.kind === "key"
          ? t("Type the key word first, then the phrases, then the whole sentence.", "Gõ từ khoá trước, rồi tới cụm, rồi cả câu.")
          : cur.kind === "chunk"
            ? t("Now this phrase.", "Giờ tới cụm này.")
            : t("Now the whole sentence, by its meaning below.", "Giờ gõ cả câu theo nghĩa bên dưới.");

  return (
    <div className="ln">
    <div className="ln-typing">
      <div className="ln-card ln-type">
        <div className="ln-type-head">
          <span className="ln-ico" style={{ color: "var(--lp)" }}><AlignLeft aria-hidden /></span>
          <div style={{ minWidth: 0 }}>
            <h4>{t("Sentence typing", "Gõ câu")}{title ? ` · ${title}` : ""}</h4>
            <p>
              {t(`Sentence ${at + 1} / ${sentences.length}`, `Câu ${at + 1} / ${sentences.length}`)}
              {wrongs > 0 ? ` · ${t(`${wrongs} wrong`, `sai ${wrongs} lần`)}` : ""}
            </p>
          </div>
          {levelTag && levelTag !== "—" && <span className="ln-tag" style={{ marginLeft: "auto" }}>{levelTag}</span>}
          <button
            type="button"
            className="ln-opt"
            style={levelTag && levelTag !== "—" ? undefined : { marginLeft: "auto" }}
            onClick={() => { stopSpeaking(); stopMic.current?.(); onExit(); }}
          >
            {t("Stop", "Dừng")}
          </button>
        </div>

        <div className="ln-type-body">
          <div
            className="ln-bar pine"
            role="progressbar"
            aria-valuenow={Math.round(((at + step / steps.length) / sentences.length) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t(`Sentence ${at + 1} of ${sentences.length}`, `Câu ${at + 1} trên ${sentences.length}`)}
          >
            <i style={{ width: `${((at + step / steps.length) / sentences.length) * 100}%` }} />
          </div>

          {steps.length > 1 && (
            <div className="ln-kidstep" aria-hidden>
              {steps.map((x, i) => (
                <i
                  key={i}
                  className={i < step || (i === step && stepOk) ? "done" : i === step ? "cur" : ""}
                  style={{ width: x.kind === "sentence" ? 40 : 20 }}
                />
              ))}
            </div>
          )}

          {mode === "speak" && !canSpeak && (
            <div className="ln-fix" role="status" style={{ marginTop: 18 }}>
              <span className="ln-chk go"><AlertCircle /></span>
              <span>
                {t(
                  "This browser cannot turn speech into text, so you will type what you hear instead.",
                  "Trình duyệt này không nhận được giọng nói, nên bạn gõ lại điều nghe được thay vì nói."
                )}
              </span>
            </div>
          )}

          <div style={{ marginTop: 26, display: "flex", justifyContent: "center" }}>
            <div className="ln-hint">
              <b>{t(KIND_LABEL[cur.kind][0], KIND_LABEL[cur.kind][1])}</b>
              {hintText}
            </div>
          </div>

          <WordChips
            text={cur.en}
            revealed={revealed}
            revealAll={stepOk || stepShown}
            marks={marks}
            typed={displayTokens(typedAtCheck).length}
            annotations={ann[cur.en] ?? null}
          />

          {showMeaning && <p className="ln-vi">{cur.vi}</p>}

          <div className={`ln-typebox ${marks ? "bad" : ""}`}>
            <input
              ref={inputRef}
              autoFocus
              value={input}
              disabled={stepOk}
              onChange={(e) => { setInput(e.target.value); setMarks(undefined); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); check(); }
                else if (e.key === " " && e.ctrlKey) { e.preventDefault(); hint(); }
              }}
              placeholder={
                effectiveMode === "speak"
                  ? t("Press the mic and speak — or type", "Bấm micro rồi nói — hoặc gõ")
                  : t("Type in English…", "Gõ tiếng Anh…")
              }
              aria-label={t("Your answer", "Câu trả lời của bạn")}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {effectiveMode === "speak" && (
              <button
                type="button"
                onClick={toggleMic}
                disabled={stepOk}
                className="ln-btn wine sm"
                aria-label={listening ? t("Stop", "Dừng") : t("Speak", "Nói")}
              >
                {listening ? <MicOff aria-hidden /> : <Mic aria-hidden />}
              </button>
            )}
            <button type="button" onClick={() => check()} disabled={!input.trim() || stepOk} className="ln-btn pine sm">
              {stepOk ? <Check aria-hidden /> : null}
              {t("Check", "Kiểm tra")}
            </button>
          </div>

          {micError && <div className="ln-fix" role="alert"><span className="ln-chk go">!</span><span>{micError}</span></div>}

          {stepOk ? (
            <div className="ln-fix ok" role="status">
              <span className="ln-chk ok"><Check /></span>
              <span>{cur.en}</span>
            </div>
          ) : fix ? (
            <div className="ln-fix" role="status">
              <span className="ln-chk go">!</span>
              <span>
                {fix}{" "}
                {helped && t("This sentence goes to the Mistake book when you finish it.", "Câu này sẽ vào Sổ lỗi sai khi bạn qua câu.")}
                {!helped && t("A hint or the answer sends it to the Mistake book.", "Dùng gợi ý hoặc xem đáp án thì câu vào Sổ lỗi sai.")}
              </span>
            </div>
          ) : stepShown ? (
            <div className="ln-fix" role="status">
              <span className="ln-chk go">!</span>
              <span>{t("Now type it yourself to move on. This sentence goes to the Mistake book.", "Giờ tự gõ lại để đi tiếp. Câu này sẽ vào Sổ lỗi sai.")}</span>
            </div>
          ) : null}

          {!stepOk && (
            <div className="ln-tools">
              {canHear && (
                <>
                  <button type="button" onClick={() => play()} className="ln-opt"><Volume2 aria-hidden />{t("Listen", "Phát âm")}</button>
                  {effectiveMode !== "meaning" && (
                    <button type="button" onClick={() => play(0.6)} className="ln-opt"><Gauge aria-hidden />{t("Slower", "Chậm")}</button>
                  )}
                </>
              )}
              {effectiveMode !== "meaning" && (
                <button type="button" onClick={() => setShowMeaning((v) => !v)} className="ln-opt">
                  {showMeaning ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  {showMeaning ? t("Hide meaning", "Ẩn nghĩa") : t("Show meaning", "Hiện nghĩa")}
                </button>
              )}
              <button type="button" onClick={hint} className="ln-opt"><Lightbulb aria-hidden />{t("Next word", "Gợi ý 1 chữ")}</button>
              <button type="button" onClick={reveal} disabled={stepShown} className="ln-opt"><Eye aria-hidden />{t("Answer", "Đáp án")}</button>
            </div>
          )}

          <div className="ln-keys">
            <span className="ln-key"><kbd>Enter</kbd>{t("check", "kiểm tra")}</span>
            <span className="ln-key"><kbd>Ctrl Space</kbd>{t("next word", "gợi ý 1 chữ")}</span>
          </div>
        </div>
      </div>

      <div className="ln-notes">
        <div className="ln-card ln-note">
          <span className="nd">01</span>
          <h4>{t("Typing means recalling", "Gõ là phải nhớ lại")}</h4>
          <p>{t("Reading only needs you to recognise words. Typing makes you rebuild the sentence.", "Đọc chỉ cần nhận ra chữ. Gõ buộc bạn tự dựng lại câu.")}</p>
        </div>
        <div className="ln-card ln-note">
          <span className="nd">02</span>
          <h4>{t("Fix it where it went wrong", "Sai đâu sửa đó")}</h4>
          <p>{t("The wrong word is marked right away and explained in Vietnamese.", "Chỗ sai được tô ngay và giải thích bằng tiếng Việt.")}</p>
        </div>
        <div className="ln-card ln-note">
          <span className="nd">03</span>
          <h4>{t("Missed sentences come back", "Câu sai quay lại")}</h4>
          <p>{t("A sentence you needed help with goes to the Mistake book and is scheduled for review.", "Câu phải nhờ gợi ý hoặc đáp án vào Sổ lỗi sai và được hẹn ôn lại.")}</p>
        </div>
      </div>
    </div>
    </div>
  );
}
