"use client";

import { useSyncExternalStore } from "react";

// Độ dày của Tài chính › Tổng quan: "brief" (Gọn, mặc định) hoặc "full" (Đầy đủ).
// Nhớ theo trình duyệt. Trình duyệt chặn localStorage thì vẫn đổi được trong phiên.

export type Density = "brief" | "full";

const KEY = "crucible.finance.density";
const listeners = new Set<() => void>();
let memory: Density | null = null;

function read(): Density {
  if (memory) return memory;
  try {
    return localStorage.getItem(KEY) === "full" ? "full" : "brief";
  } catch {
    return "brief";
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setDensity(d: Density) {
  memory = d;
  try {
    localStorage.setItem(KEY, d);
  } catch { /* chế độ riêng tư: giữ trong phiên */ }
  listeners.forEach((fn) => fn());
}

export function useDensity(): Density {
  return useSyncExternalStore(subscribe, read, () => "brief");
}
