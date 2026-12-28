import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";

export async function GET() {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const [reports, records, devices] = await Promise.all([
      db.report.findMany({ where: { companyId: user.companyId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, title: true, type: true, periodStart: true, periodEnd: true } }),
      db.monthlyRecord.count({ where: { companyId: user.companyId } }),
      db.device.findMany({ where: { companyId: user.companyId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, deviceId: true, facility: true } }),
    ]);
    return Response.json({ items: [
      { id: user.companyId, type: "company", name: user.company.name, detail: user.company.industry },
      ...(records ? [{ id: "company-records", type: "records", name: "Emissions data", detail: `${records} monthly records` }] : []),
      ...reports.map((report) => ({ id: report.id, type: "report", name: report.title, detail: `${report.type} · ${report.periodStart} – ${report.periodEnd}` })),
      ...devices.map((device) => ({ id: device.id, type: "device", name: device.name, detail: `${device.deviceId} · ${device.facility}` })),
    ] });
  });
}
