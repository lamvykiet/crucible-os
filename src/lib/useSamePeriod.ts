"use client";

import { useEffect, useState } from "react";

// Chi của một quãng ngày đặt cạnh CÙNG KỲ THÁNG TRƯỚC (api/finance/same-period).
// Dùng chung cho thẻ so sánh đầy đủ và dòng so sánh một câu, để hai nơi không
// tính "cùng kỳ" theo hai kiểu.

export interface PeriodSide {
  from: string;
  to: string;
  total: number;
  count: number;
  groups: { name: string; amount: number }[];
}

export function useSamePeriod(from: string, to: string, refreshKey = 0) {
  const q = `${from}|${to}|${refreshKey}`;
  const [res, setRes] = useState<{ q: string; data: { cur: PeriodSide; prev: PeriodSide } | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const key = `${from}|${to}|${refreshKey}`;
    (async () => {
      try {
        const r = await fetch(`/api/finance/same-period?from=${from}&to=${to}`, { signal: controller.signal });
        const j = await r.json();
        if (!controller.signal.aborted) setRes({ q: key, data: j?.success ? j.data : null });
      } catch {
        if (!controller.signal.aborted) setRes({ q: key, data: null });
      }
    })();
    return () => controller.abort();
  }, [from, to, refreshKey]);

  // Kết quả của quãng khác không được đứng dưới tên của quãng đang xem.
  const current = res && res.q === q ? res : null;
  return { ready: current?.data ?? null, failed: !!current && !current.data };
}
