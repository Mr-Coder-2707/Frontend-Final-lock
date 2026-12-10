import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";

export async function GET() {
  return withSession(async (user) => {
    const uploads = await db.uploadFile.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { name: true } } },
    });
    return Response.json(
      uploads.map((u) => ({
        id: u.id,
        filename: u.filename,
        fileType: u.fileType,
        sizeKb: u.sizeKb,
        status: u.status as "processed" | "failed",
        rowsAdded: u.rowsAdded,
        findings: safeParse(u.findings),
        createdAt: u.createdAt.toISOString(),
        uploadedBy: u.user.name,
      })),
    );
  });
}

function safeParse(json: string): { row: number; field: string; message: string }[] {
  try {
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}
