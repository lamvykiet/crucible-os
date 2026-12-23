import type { SupplierSuggestion } from "./useSuppliers";

// Gợi ý nhanh trong form ghi giao dịch, suy từ lịch sử của chính người dùng.

/** Bốn nhóm hay dùng nhất của loại giao dịch này; thiếu thì lấy tiếp trong danh mục. */
export function topGroups(suppliers: SupplierSuggestion[], type: string, groupNames: string[], n = 4): string[] {
  const score = new Map<string, number>();
  for (const s of suppliers) {
    const g = s.defaultsByType[type]?.categoryGroup;
    // Nhóm đã tắt hoặc đã đổi tên không còn trong danh mục thì không gợi ý.
    if (g && groupNames.includes(g)) score.set(g, (score.get(g) ?? 0) + s.count);
  }
  const used = [...score.entries()].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).map(([g]) => g);
  return [...used, ...groupNames.filter((g) => !used.includes(g))].slice(0, n);
}

/** Những nơi hay tới nhất của loại giao dịch này. Danh sách đã xếp theo số lần dùng. */
export function topSuppliers(suppliers: SupplierSuggestion[], type: string, n = 4): SupplierSuggestion[] {
  return suppliers.filter((s) => s.count > 1 && s.defaultsByType[type]).slice(0, n);
}
