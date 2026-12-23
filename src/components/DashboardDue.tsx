"use client";

import Link from "next/link";
import { CreditCard, Landmark } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { useLanguage } from "@/lib/LanguageContext";
import { summarize } from "@/lib/dashboardDue";
import { useDashboardDue } from "@/lib/useDashboardDue";
import { formatVND } from "@/lib/formatMoney";
import styles from "./DashboardDue.module.css";

export default function DashboardDue() {
  const {t} = useLanguage();
  const {snapshot, retry} = useDashboardDue();
  const {visible, more, empty} = summarize(snapshot);
  const late = visible.some(row => row.days < 0);
  const failed = snapshot.cards.state === "error" || snapshot.debts.state === "error";
  const bothLoading = snapshot.cards.state === "loading" && snapshot.debts.state === "loading";

  return (
    <GlassCard className={`ov-due ${styles.panel} ${late ? "late" : ""}`}>
      <h2 className="c-hd-t c-serif">{t("Payment dates", "Lịch đến hạn")}</h2>
      {snapshot.expired ? (
        <Link className={styles.action} href="/login">{t("Sign in again", "Đăng nhập lại để xem kỳ hạn")}</Link>
      ) : <>
        <div role="status" aria-live="polite">
          {empty && <p>{t("No loan dates in the past 30 days, today or the next 30 days. No card dates from today through the next 30 days.",
            "Không có kỳ trả nợ trong 30 ngày qua, hôm nay hoặc 30 ngày tới. Không có hạn thẻ từ hôm nay đến 30 ngày tới.")}</p>}
          {visible.map(row => {
            const Icon = row.card ? CreditCard : Landmark;
            const [year,month,day] = row.date.split("-");
            const n = Math.abs(row.days);
            const duration = n === 1 ? "1 day" : n + " days";
            return <div key={(row.card ? "card:" : "debt:") + row.id} className={styles.row}>
              <Icon size={18} aria-hidden />
              <div>
                <strong>{row.name}</strong>
                <p>{row.card && t("Estimated card date · ","Hạn thẻ dự kiến · ")}
                  <time dateTime={row.date}>{day}/{month}/{year}</time>
                  {" · "}<span className={row.days < 0 ? styles.past : undefined}>
                    {row.days < 0 ? t(duration + " past estimate", "Đã qua ngày dự kiến " + n + " ngày")
                      : row.days === 0 ? t("Today","Hôm nay") : t(duration + " left","Còn " + n + " ngày")}
                  </span>
                </p>
                {row.extra > 0 && <p>{t("Other instalments in range: " + row.extra,"Còn " + row.extra + " kỳ khác trong khoảng này")}</p>}
              </div>
              <div className={styles.amount}>
                {row.card ? t("Balance","Dư nợ") : t("Estimated","Tạm tính")}
                <strong>{formatVND(row.amount)}</strong>
              </div>
            </div>;
          })}
          {more > 0 && <p>{t("Additional entries loaded: " + more,"Còn " + more + " khoản trong dữ liệu đã đọc")}</p>}
          {/* Khoản đến hạn trước, tình trạng nguồn sau: người ta mở thẻ để xem ngày. */}
          {bothLoading ? <p>{t("Loading loans and cards…","Đang tải lịch nợ và hạn thẻ…")}</p> :
            (["debts","cards"] as const).map(source => {
              const result = snapshot[source];
              const name = source === "cards" ? t("card dates","hạn thẻ") : t("loan schedule","lịch nợ");
              switch (result.state) {
                case "loading": return <p key={source}>{t("Loading " + name,"Đang tải " + name)}…</p>;
                case "forbidden": return <p key={source}>{t("No access to " + name,"Không có quyền xem " + name)}</p>;
                case "error": return <p key={source}>{t("Unable to load " + name,"Chưa đọc được " + name)}</p>;
                case "partial": return <p key={source}>
                  {t("Incomplete " + name,"Chưa đọc đủ " + name)}.{" "}
                  {result.missingDay && t("Check missing dates in Accounts.","Kiểm tra ngày hạn thẻ trong Tài khoản.")}
                </p>;
                default: return null;
              }
            })}
        </div>
        <div className={styles.actions}>
          {failed && <button type="button" className={styles.action} onClick={retry}>{t("Retry","Thử lại")}</button>}
          <Link className={styles.action} href="/finance?tab=debts">{t("Loans","Khoản nợ")}</Link>
          <Link className={styles.action} href="/finance?tab=accounts">{t("Accounts","Tài khoản")}</Link>
        </div>
      </>}
    </GlassCard>
  );
}
