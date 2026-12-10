import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { monthTotal } from "@/lib/emissions";

export async function GET() {
  return withSession(async (user) => {
    const records = await db.monthlyRecord.findMany({
      where: { companyId: user.companyId },
      orderBy: { month: "asc" },
    });
    return Response.json(
      records.map((r) => ({
        month: r.month,
        fuel: r.fuel,
        process: r.process,
        electricity: r.electricity,
        transport: r.transport,
        rawMaterials: r.rawMaterials,
        waste: r.waste,
        energy: r.energy,
        output: r.output,
        total: monthTotal(r),
      })),
    );
  });
}
