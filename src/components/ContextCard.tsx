"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Check, Landmark, Layers, Receipt, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useQuickActions } from "@/components/QuickActions";
import { useSidebar } from "@/components/SidebarState";
import { useWorkQueue, type WorkKind } from "@/lib/useWorkQueue";
import { formatVND } from "@/lib/formatMoney";
import { clamp, useSpring, type Spring } from "@/lib/spring";

/**
 * Thẻ ngữ cảnh (demo `.pwrap` / `.ctxm`): việc cần làm nhất lúc này, SỐ THẬT từ
 * `useWorkQueue` (hoá đơn chờ > thẻ ôn đến hạn > nợ ≤ 3 ngày > xong). Đang tải
 * hay lỗi API thì `top === null` → không vẽ gì (không bịa, không nói "xong").
 *
 *   `ContextCard`   — đáy sidebar. Mở: thẻ đủ nút. Thu: nút tròn + chấm số.
 *   `ContextBanner` — điện thoại: banner kính nhỏ đầu Tổng quan, ẩn khi "xong".
 *
 * Hành động: hoá đơn → mở `ReviewQueueModal` (qua `QuickActionsProvider`); thẻ ôn →
 * `/learning/flashcards` (màn ôn thẻ thật); nợ → `/finance?tab=debts`.
 */
interface View {
  kind: WorkKind;
  icon: LucideIcon;
  small: string;
  big: string;
  desc: string;
  btn: string;
  badge: string;
  tip: string;
  /** Banner điện thoại: tiêu đề một dòng và nhãn nút ngắn. */
  mTitle: string;
  mBtn: string;
}

function useView(): { view: View | null; act: () => void } {
  const { t } = useLanguage();
  const router = useRouter();
  const { open } = useQuickActions();
  const { top } = useWorkQueue();

  const act = () => {
    if (!top) return;
    if (top.kind === "bill") open("review");
    else if (top.kind === "cards") router.push("/learning/flashcards");
    else if (top.kind === "debt") router.push("/finance?tab=debts");
  };

  if (!top) return { view: null, act };
  if (top.kind === "bill") {
    const n = top.count;
    return {
      act,
      view: {
        kind: "bill", icon: Receipt,
        small: t("Waiting", "Đang chờ"),
        big: t(`${n} receipt${n > 1 ? "s" : ""}`, `${n} hoá đơn`),
        desc: t("Scanned, not in the ledger yet", "Đã quét, chưa vào sổ"),
        btn: t("Review now", "Duyệt ngay"),
        badge: n > 99 ? "99+" : String(n),
        tip: t(`${n} receipts to review`, `${n} hoá đơn chờ duyệt`),
        mTitle: t(`${n} receipt${n > 1 ? "s" : ""} to review`, `${n} hoá đơn chờ duyệt`),
        mBtn: t("Review", "Duyệt"),
      },
    };
  }
  if (top.kind === "cards") {
    const n = top.count;
    return {
      act,
      view: {
        kind: "cards", icon: Layers,
        small: t("Cards due", "Thẻ ôn đến hạn"),
        big: t(`${n} card${n > 1 ? "s" : ""}`, `${n} thẻ`),
        desc: t("Ready to review", "Sẵn sàng để ôn"),
        btn: t("Review now", "Ôn ngay"),
        badge: n > 99 ? "99+" : String(n),
        tip: t(`${n} cards due`, `${n} thẻ đến hạn`),
        mTitle: t(`${n} card${n > 1 ? "s" : ""} due for review`, `${n} thẻ đến hạn ôn`),
        mBtn: t("Review", "Ôn"),
      },
    };
  }
  if (top.kind === "debt" && top.debt) {
    const d = top.debt;
    const dd = `${d.dueDate.slice(8, 10)}/${d.dueDate.slice(5, 7)}`;
    const small =
      d.days < 0
        ? t(`Overdue ${-d.days} day${d.days < -1 ? "s" : ""}`, `Quá hạn ${-d.days} ngày`)
        : d.days === 0
          ? t("Due today", "Đến hạn hôm nay")
          : t(`${d.days} day${d.days > 1 ? "s" : ""} left`, `Còn ${d.days} ngày`);
    return {
      act,
      view: {
        kind: "debt", icon: Landmark, small, big: d.name,
        desc: `${formatVND(d.amount)} · ${t("due", "hạn")} ${dd}`,
        btn: t("View", "Xem"), badge: "!",
        tip: `${d.name}: ${small}, ${formatVND(d.amount)}`,
        mTitle: `${d.name} · ${small}`,
        mBtn: t("View", "Xem"),
      },
    };
  }
  return {
    act,
    view: {
      kind: "done", icon: Check,
      small: t("Nothing waiting", "Không còn gì chờ"),
      big: t("All done", "Đã xong việc"),
      desc: "", btn: "", badge: "",
      tip: t("Nothing left for today", "Hôm nay đã xong việc"),
      mTitle: t("All done today", "Đã xong việc hôm nay"), mBtn: "",
    },
  };
}

export function ContextCard() {
  const { view, act } = useView();
  const { open } = useSidebar();
  const wrapRef = useRef<HTMLDivElement>(null);
  const done = view?.kind === "done";

  // `--cf` 1 = thẻ đủ nút, 0 = thẻ gọn "xong": lò xo, ngắt được. Chữ đổi trạng thái thì mờ đi rồi hiện lại.
  const [cf] = useSpringHolder(wrapRef, "--cf", 1);
  useEffect(() => {
    cf.to(done ? 0 : 1);
  }, [cf, done]);

  if (!view) return null;
  const Icon = view.icon;
  return (
    <div ref={wrapRef} className="c-pwrap" data-ctx={view.kind}>
      <div className="c-pcard">
        <div className="c-ph">
          <button type="button" className="c-pi" onClick={act} disabled={done} aria-label={view.tip} data-tip={view.tip}>
            <Icon aria-hidden />
          </button>
          <div className="c-pt" inert={!open}>
            <small>{view.small}</small>
            <b className="c-serif">{view.big}</b>
          </div>
        </div>
        <div inert={!open || done}>
          {view.desc && <p className="c-pd">{view.desc}</p>}
          {view.btn && (
            <button type="button" className="c-pbtn" onClick={act} tabIndex={open ? 0 : -1}>
              {view.btn}
            </button>
          )}
        </div>
      </div>
      {view.badge && <span className="c-pbadge" aria-hidden>{view.badge}</span>}
    </div>
  );
}

/** Lò xo ghi một biến CSS lên phần tử (không render lại). */
function useSpringHolder(ref: React.RefObject<HTMLElement | null>, prop: string, init: number): [Spring] {
  const sp = useSpring((v) => ref.current?.style.setProperty(prop, clamp(v).toFixed(4)), "ui", init, 0.002);
  return [sp];
}

export function ContextBanner() {
  const { view, act } = useView();
  if (!view || view.kind === "done") return null;
  const Icon = view.icon;
  return (
    <button type="button" className="c-ctxm" data-ctx={view.kind} onClick={act}>
      <span className="c-ci"><Icon aria-hidden /></span>
      <span className="c-cmt">
        <b>{view.mTitle}</b>
        <span>{view.desc}</span>
      </span>
      <span className="c-btn c-btn-primary c-btn-sm">{view.mBtn}</span>
    </button>
  );
}
