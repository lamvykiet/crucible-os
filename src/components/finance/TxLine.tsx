"use client";

import { createElement, type ReactNode } from "react";
import { groupIcon } from "@/lib/groupViz";
import { formatVND } from "@/lib/formatMoney";

// Một dòng giao dịch, dùng chung cho thẻ Ngày và tab Lịch sử để hai nơi không
// hiện dấu và màu theo hai kiểu.
//
// Chi là số MỨC nên màu mực kèm dấu trừ; chỉ tiền VÀO (thu, hoàn) mới mang màu
// tốt kèm dấu cộng. Chuyển khoản và điều chỉnh không phải thu hay chi nên không
// gắn dấu.

export function amountSign(type: string): "−" | "+" | "" {
  const k = type?.trim().toLowerCase();
  return k === "expense" ? "−" : k === "income" || k === "refund" ? "+" : "";
}

/** Số có dấu cho một TỔNG đã trừ sẵn: 180000 chi → "−180.000 ₫". */
export function signedSpend(spent: number): string {
  if (spent === 0) return formatVND(0);
  return `${spent > 0 ? "−" : "+"}${formatVND(Math.abs(spent))}`;
}

export default function TxLine({
  title,
  meta,
  note,
  type,
  amount,
  group,
  onOpen,
  footer,
}: {
  title: ReactNode;
  /** "Ăn uống · Bữa trưa · Timo" */
  meta: ReactNode;
  note?: ReactNode;
  type: string;
  amount: number;
  /** Tên nhóm CHUẨN, để lấy icon. */
  group: string;
  /** Có thì cả dòng là một nút (mở form sửa). */
  onOpen?: () => void;
  footer?: ReactNode;
}) {
  const sign = amountSign(type);
  const body = (
    <>
      <span className="c-tile lg nb">{createElement(groupIcon(group), { "aria-hidden": true })}</span>
      <span className="g">
        <span className="p">{title}</span>
        <span className="s">{meta}</span>
        {note && <span className="s">{note}</span>}
        {footer}
      </span>
      <span className={`r whitespace-nowrap ${sign === "+" ? "pos" : ""}`}>{sign}{formatVND(amount).replace(/\s*₫$/, "")}<small className="u"> ₫</small></span>
    </>
  );
  return onOpen ? (
    <li className="ov-lw">
      <button type="button" className="ov-li" onClick={onOpen}>{body}</button>
    </li>
  ) : (
    <li className="ov-li">{body}</li>
  );
}
