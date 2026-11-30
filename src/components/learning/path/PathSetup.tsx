"use client";

import { useState } from "react";
import { ArrowRight, Loader2, Target } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { PATH_LEVELS } from "@/lib/learningPath";

export const PATH_BANDS = ["4.0", "4.5", "5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0"];
export const PATH_MINUTES = [30, 45, 60, 90];

/**
 * Thiết lập lộ trình lần đầu: ba câu hỏi (cấp hiện tại, band mục tiêu, phút mỗi
 * ngày), không bắt làm bài xếp lớp. Ghi bằng `PUT /api/learning/path` — cùng API
 * với nút "Sửa" của trang Lộ trình. Dùng ở hai nơi: ô bên phải hero Trang Tiếng
 * Anh và hero trang Lộ trình (trạng thái `pref = null`, KHÔNG hiện 0%).
 */
export default function PathSetup({ languageId, onSaved }: { languageId: string; onSaved: () => void }) {
  const { t } = useLanguage();
  const [level, setLevel] = useState("B1");
  const [band, setBand] = useState("6.5");
  const [minutes, setMinutes] = useState(45);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/learning/path", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ languageId, level, targetBand: band, minutesPerDay: minutes }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Không lưu được");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được");
    } finally {
      setSaving(false);
    }
  };

  const opt = (on: boolean, label: string, pick: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={pick} className={`ln-opt ${on ? "on" : ""}`}>
      {label}
    </button>
  );

  return (
    <div className="ln-setup">
      <div className="ln-next-top">
        <span className="ln-ico" style={{ color: "var(--lw)" }}><Target aria-hidden /></span>
        <div>
          <h4>{t("Set up in 3 steps", "Thiết lập trong 3 bước")}</h4>
          <p>{t("You can change it any time", "Có thể đổi lại bất cứ lúc nào")}</p>
        </div>
      </div>
      <div className="body">
        <div className="ln-step">
          <span className="nd">1</span>
          <b>{t("Your level now", "Cấp hiện tại của bạn")}</b>
          <div className="opts">{PATH_LEVELS.map((lv) => opt(level === lv, lv, () => setLevel(lv)))}</div>
        </div>
        <div className="ln-step">
          <span className="nd">2</span>
          <b>{t("IELTS target", "Mục tiêu IELTS")}</b>
          <div className="opts">{PATH_BANDS.map((b) => opt(band === b, b, () => setBand(b)))}</div>
        </div>
        <div className="ln-step">
          <span className="nd">3</span>
          <b>{t("Time per day", "Thời gian mỗi ngày")}</b>
          <div className="opts">
            {PATH_MINUTES.map((m) => opt(minutes === m, t(`${m} min`, `${m} phút`), () => setMinutes(m)))}
          </div>
        </div>
        {error && <p className="ln-empty" role="alert" style={{ color: "var(--lwt)" }}>{error}</p>}
        <div style={{ paddingTop: 14 }}>
          <button type="button" disabled={saving} onClick={() => void save()} className="ln-btn wine" style={{ width: "100%" }}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {t("Start the path", "Bắt đầu lộ trình")}
            {!saving && <ArrowRight aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}
