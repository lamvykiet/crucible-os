import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { backupJson, backupPlan, delegateName, type ModelMeta } from "@/lib/backup";

type Finder = { findMany: (args: { where: Record<string, unknown> }) => Promise<unknown[]> };

/**
 * Xuất MỌI bảng của người dùng, mỗi bảng một mảng.
 *
 * Trả theo luồng, từng bảng một: gộp hết vào bộ nhớ thì vừa vượt giới hạn 4,5 MB
 * của một phản hồi Vercel, vừa mở 60 truy vấn cùng lúc. Lỗi giữa chừng thì luồng
 * bị cắt và trình duyệt báo tải hỏng. `"complete": true` ở CUỐI file là dấu hiệu
 * bản sao lưu đủ; thiếu nó là file dở.
 */
export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const plan = backupPlan(Prisma.dmmf.datamodel.models as unknown as ModelMeta[]);
    const enc = new TextEncoder();
    const clients = prisma as unknown as Record<string, Finder>;
    const read = (i: number) => clients[delegateName(plan[i].model)].findMany({ where: plan[i].where(user.id) });

    // Bảng đầu đọc TRƯỚC khi trả 200: DB sập thì người dùng nhận lỗi thật, không phải file rỗng.
    const first = await read(0);
    const counts: Record<string, number> = {};
    let i = 0;

    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (i === 0) {
            controller.enqueue(enc.encode(
              `{"exportDate":${JSON.stringify(new Date().toISOString())},"user":${backupJson({ id: user.id, email: user.email })},"tables":{\n`
            ));
          }
          if (i < plan.length) {
            const rows = i === 0 ? first : await read(i);
            counts[plan[i].model] = rows.length;
            controller.enqueue(enc.encode(`${i ? ",\n" : ""}${JSON.stringify(plan[i].model)}:${backupJson(rows)}`));
            i++;
            return;
          }
          controller.enqueue(enc.encode(`\n},"counts":${JSON.stringify(counts)},"complete":true}\n`));
          controller.close();
        } catch (error) {
          console.error("Backup export error:", plan[i]?.model, error);
          controller.error(error);
        }
      },
    });

    return new NextResponse(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Disposition": `attachment; filename="crucible-backup-${new Date().toISOString().split("T")[0]}.json"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to export data";
    console.error("Backup export error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
