import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  source: z.string().trim().max(64).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    await db.earlyAccess.upsert({
      where: { email: parsed.data.email },
      update: {},
      create: {
        email: parsed.data.email,
        source: parsed.data.source ?? "landing-cta",
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[early-access] failed:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to save your request right now." },
      { status: 500 }
    );
  }
}
