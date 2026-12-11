import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";

const REQUIRED = ["month", "fuel", "process", "electricity", "transport", "rawMaterials", "waste", "energy", "output"] as const;

function num(v: unknown): number {
  if (typeof v === "number") return v;
  const n = Number(String(v ?? "").replace(/[, ]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

function normalizeMonth(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  const m1 = s.match(/^(\d{4})\/(\d{1,2})$/);
  if (m1) return `${m1[1]}-${m1[2].padStart(2, "0")}`;
  const m2 = s.match(/^(\d{1,2})\/(\d{4})$/); // MM/YYYY
  if (m2) return `${m2[2]}-${m2[1].padStart(2, "0")}`;
  const m3 = s.match(/^([A-Za-z]{3,})[\s-]?(\d{2,4})$/); // Jan 24 / January 2024
  if (m3) {
    const names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const idx = names.indexOf(m3[1].slice(0, 3).toLowerCase());
    if (idx >= 0) {
      let year = Number(m3[2]);
      if (year < 100) year += 2000;
      return `${year}-${String(idx + 1).padStart(2, "0")}`;
    }
  }
  return null;
}

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const body = (await req.json().catch(() => null)) as { filename?: string; rows?: Record<string, unknown>[] } | null;
    const filename = body?.filename || "upload.csv";
    const rawRows = Array.isArray(body?.rows) ? body!.rows! : [];
    const ext = filename.split(".").pop()?.toLowerCase() || "";

    if (!["csv", "json"].includes(ext)) {
      return Response.json({ error: "INVALID_TYPE" }, { status: 400 });
    }

    const findings: { row: number; field: string; message: string }[] = [];
    const valid: {
      month: string;
      fuel: number;
      process: number;
      electricity: number;
      transport: number;
      rawMaterials: number;
      waste: number;
      energy: number;
      output: number;
    }[] = [];

    rawRows.forEach((row, i) => {
      const rowNo = i + 2; // header row = 1
      const month = normalizeMonth(row.month ?? row.Month ?? row["Month"]);
      if (!month) {
        findings.push({ row: rowNo, field: "month", message: "Missing or unrecognized month" });
        return;
      }
      const values: Record<string, number> = {};
      let bad = false;
      for (const key of REQUIRED.slice(1)) {
        const v = num(row[key] ?? row[key[0].toUpperCase() + key.slice(1)]);
        if (Number.isNaN(v)) {
          findings.push({ row: rowNo, field: key, message: "Missing or non-numeric value" });
          bad = true;
        } else if (v < 0) {
          findings.push({ row: rowNo, field: key, message: "Negative value" });
          bad = true;
        }
        values[key] = v;
      }
      if (bad) return;
      valid.push({ month, ...values } as (typeof valid)[number]);
    });

    let rowsAdded = 0;
    for (const r of valid) {
      await db.monthlyRecord.upsert({
        where: { companyId_month: { companyId: user.companyId, month: r.month } },
        create: { ...r, companyId: user.companyId },
        update: { ...r },
      });
      rowsAdded++;
    }

    const upload = await db.uploadFile.create({
      data: {
        companyId: user.companyId,
        userId: user.id,
        filename,
        fileType: ext,
        sizeKb: Math.max(1, Math.round(JSON.stringify(rawRows).length / 1024)),
        status: findings.length && rowsAdded === 0 ? "failed" : "processed",
        rowsAdded,
        findings: JSON.stringify(findings.slice(0, 50)),
      },
      include: { user: { select: { name: true } } },
    });

    if (rowsAdded > 0) {
      await db.activityLog.create({
        data: {
          companyId: user.companyId,
          activity: "Data uploaded",
          details: `${filename} — ${rowsAdded} monthly records ${findings.length ? "with findings" : "validated cleanly"}`,
          status: "Completed",
        },
      });
    }

    return Response.json({
      upload: {
        id: upload.id,
        filename: upload.filename,
        fileType: upload.fileType,
        sizeKb: upload.sizeKb,
        status: upload.status as "processed" | "failed",
        rowsAdded: upload.rowsAdded,
        findings: findings.slice(0, 50),
        createdAt: upload.createdAt.toISOString(),
        uploadedBy: upload.user.name,
      },
      rowsAdded,
      findings: findings.slice(0, 50),
    });
  });
}
