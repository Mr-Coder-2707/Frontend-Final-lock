import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { monthTotal } from "@/lib/emissions";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const records = await db.monthlyRecord.findMany({
    where: { companyId: user.companyId },
    orderBy: { month: "asc" },
  });

  const header = "month,fuel,process,electricity,transport,rawMaterials,waste,total,energy,output";
  const lines = records.map((r) =>
    [
      r.month,
      r.fuel,
      r.process,
      r.electricity,
      r.transport,
      r.rawMaterials,
      r.waste,
      monthTotal(r),
      r.energy,
      r.output,
    ].join(","),
  );

  return new Response([header, ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="carbona-monthly-records.csv"`,
    },
  });
}
