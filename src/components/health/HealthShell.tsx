"use client";

import { useState, type ReactNode } from "react";
import { AlertCircle, Loader2, Pencil, UserPlus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useTodayLabel } from "@/components/TopBar";
import { useHealth } from "@/components/health/HealthContext";
import ProfileModal from "@/components/health/ProfileModal";
import type { HealthProfile } from "@/components/health/types";

/**
 * Khung chung của ba màn Sức khoẻ. MỘT hàng đầu trang (`fin-pghd`) như Tổng quan: bên
 * trái viên ngày (Tổng quan) hoặc câu kết luận ngắn của màn (Cơ thể, Buổi tập), bên phải
 * chọn người + nút hành động của màn; hẹp thì tự xuống dòng. Tên function và tab con nằm
 * trên thanh công cụ (`TopBar`, "Sức khoẻ · Cơ thể"), nên không có tiêu đề lớn thứ hai.
 * Chưa có ai thì cả màn chỉ còn một lời mời thêm người — mọi số đo đều phải thuộc về một
 * người cụ thể.
 */
export default function HealthShell({
  actions,
  intro,
  datePill,
  children,
}: {
  /** Viên ngày hôm nay bên trái hàng chọn người (chỉ trang Tổng quan; thanh trên đã bỏ viên ngày ở đó). */
  datePill?: boolean;
  actions?: ReactNode;
  /** Đầu trang cho màn lịch sử đo, buổi tập. */
  intro?: { title: string; lede?: string };
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const today = useTodayLabel();
  const { profiles, profile, selectProfile, error, reloadProfiles } = useHealth();
  const [editing, setEditing] = useState<HealthProfile | null | "new">(null);

  return (
    <div className={`hl-page pb-28 ${datePill ? "" : "space-y-5"}`}>
      {intro && <h1 className="sr-only">{intro.title}</h1>}

      {error && (
        <div className="c-alert c-alert-error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} className="icon" />
          <span>{error}</span>
        </div>
      )}

      {profiles === null ? (
        <div className="c-card h-40 grid place-content-center text-[var(--color-text-muted)]">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : profiles.length === 0 ? (
        <section className="c-card text-center py-10 flex flex-col items-center gap-3">
          <p className="c-card-body max-w-md">
            {t(
              "Add the people you track — each one keeps their own measurements and workouts.",
              "Thêm những người cần theo dõi — mỗi người có chuỗi số đo và buổi tập riêng."
            )}
          </p>
          <button type="button" onClick={() => setEditing("new")} className="c-btn c-btn-primary">
            <UserPlus size={16} /> {t("Add a person", "Thêm người")}
          </button>
        </section>
      ) : (
        <>
          <div className="fin-pghd">
            {datePill && today ? <p className="fin-sub">{today}</p> : intro?.lede ? <p className="hl-lede">{intro.lede}</p> : <span />}
            <div className="hl-who">
              <div className="c-seg hl-seg min-w-0 overflow-x-auto hide-scrollbar" role="group" aria-label={t("Person", "Người")}>
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === profile?.id}
                    onClick={() => selectProfile(p.id)}
                    className={`c-seg-opt min-w-0 truncate ${p.id === profile?.id ? "active" : ""}`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              {profile && (
                <button type="button" onClick={() => setEditing(profile)} aria-label={t("Edit person", "Sửa thông tin người")} className="c-btn c-btn-secondary c-btn-icon flex-none">
                  <Pencil size={16} />
                </button>
              )}
              <button type="button" onClick={() => setEditing("new")} aria-label={t("Add a person", "Thêm người")} className="c-btn c-btn-secondary c-btn-icon flex-none">
                <UserPlus size={16} />
              </button>
            </div>
            {actions && <div className="hl-acts">{actions}</div>}
          </div>
          {children}
        </>
      )}

      {editing !== null && (
        <ProfileModal
          profile={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (id) => {
            setEditing(null);
            await reloadProfiles();
            if (id) selectProfile(id);
          }}
        />
      )}
    </div>
  );
}
