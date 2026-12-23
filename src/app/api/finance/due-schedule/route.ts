import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validDay } from "@/lib/dashboardDue";
import { readSchedule } from "@/lib/dashboardDueQuery";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const {user, response} = await requireUser();
    if (!user) return response;
    const day = new URL(request.url).searchParams.get("day");
    if (!validDay(day)) return Response.json({success: false}, {status: 400, headers});
    const items = await readSchedule(user.id, day, query => prisma.debtSchedule.findMany(query));
    return Response.json({success: true, data: {day, complete: true, items}}, {headers});
  } catch {
    return Response.json({success: false}, {status: 500, headers});
  }
}
