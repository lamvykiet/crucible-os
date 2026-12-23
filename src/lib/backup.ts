// Kế hoạch sao lưu: bảng nào xuất, lọc theo người dùng bằng đường nào.
//
// Bản cũ kê tay 9 bảng trong khi giao diện nói "toàn bộ dữ liệu": nợ, tài khoản,
// dự án, thói quen, sức khoẻ đều thiếu mà không ai biết cho tới lúc cần khôi phục.
// Nay danh sách suy thẳng từ schema, nên bảng thêm sau này tự có mặt; bảng nào
// không tìm được đường về người dùng thì `backupPlan` ném lỗi, và test bắt được.

export interface ModelMeta {
  name: string;
  fields: readonly {
    name: string;
    kind: string;
    type: string;
    isList: boolean;
    relationFromFields?: readonly string[];
  }[];
}

export interface BackupTable {
  model: string;
  /** Điều kiện `where` của Prisma. Bảng con lọc qua bảng cha: { exercise: { workout: { userId } } }. */
  where: (userId: string) => Record<string, unknown>;
}

/** Không xuất như một bảng: hồ sơ người dùng nằm riêng ở đầu file. */
const SKIP = new Set(["User"]);

export function backupPlan(models: readonly ModelMeta[]): BackupTable[] {
  const byName = new Map(models.map((m) => [m.name, m]));

  const path = (name: string, seen: string[]): string[] | null => {
    const m = byName.get(name);
    if (!m || seen.includes(name)) return null;
    if (m.fields.some((f) => f.name === "userId" && f.kind === "scalar")) return [];
    for (const f of m.fields) {
      if (f.kind !== "object" || f.isList || !f.relationFromFields?.length || SKIP.has(f.type)) continue;
      const rest = path(f.type, [...seen, name]);
      if (rest) return [f.name, ...rest];
    }
    return null;
  };

  return models
    .filter((m) => !SKIP.has(m.name))
    .map((m) => {
      const p = path(m.name, []);
      if (!p) throw new Error(`Bảng ${m.name} không có đường về người dùng, chưa biết sao lưu thế nào`);
      return {
        model: m.name,
        where: (userId: string) =>
          p.reduceRight<Record<string, unknown>>((inner, rel) => ({ [rel]: inner }), { userId }),
      };
    });
}

/** JSON không có BigInt. Số tiền VND còn rất xa 2^53; vượt thì giữ dạng chuỗi chứ không làm tròn. */
export function backupJson(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (typeof v !== "bigint") return v;
    const n = Number(v);
    return Number.isSafeInteger(n) ? n : v.toString();
  });
}

/** Tên trên `prisma`: model "NetWorthSnapshot" → delegate `netWorthSnapshot`. */
export const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);
