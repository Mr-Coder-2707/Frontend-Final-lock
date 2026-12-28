import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { PrismaClient } from "../.prisma-client/local/index.js";
import { getAuthModeStatus } from "../src/lib/auth/mode.ts";

const sqliteFileName = `local-auth-test-${randomUUID()}.db`;
const sqlitePath = path.resolve("prisma/local", sqliteFileName);
const sqliteUrl = `file:${sqlitePath.replaceAll("\\", "/")}`;
const sqlite = new DatabaseSync(sqlitePath);
sqlite.exec(readFileSync("prisma/local/migrations/20261226010000_local_auth_init/migration.sql", "utf8"));
sqlite.close();
const db = new PrismaClient({ datasources: { db: { url: sqliteUrl } } });

test.after(async () => {
  await db.$disconnect();
  const dbFile = sqlitePath;
  for (const suffix of ["", "-journal", "-shm", "-wal"]) rmSync(`${dbFile}${suffix}`, { force: true });
});

test("local mode needs no Supabase variables and rejects unsupported values", () => {
  const beforeMode = process.env.AUTH_MODE;
  const beforeDatabase = process.env.LOCAL_DATABASE_URL;
  try {
    process.env.AUTH_MODE = "local";
    process.env.LOCAL_DATABASE_URL = sqliteUrl;
    assert.deepEqual(getAuthModeStatus(), { mode: "local", error: null });
    process.env.AUTH_MODE = "not-a-mode";
    assert.deepEqual(getAuthModeStatus(), { mode: null, error: "AUTH_MODE_UNSUPPORTED" });
  } finally {
    if (beforeMode === undefined) delete process.env.AUTH_MODE;
    else process.env.AUTH_MODE = beforeMode;
    if (beforeDatabase === undefined) delete process.env.LOCAL_DATABASE_URL;
    else process.env.LOCAL_DATABASE_URL = beforeDatabase;
  }
});

test("company and user registration records persist with report ownership intact", async () => {
  const company = await db.company.create({ data: { name: "Local test company", industry: "Manufacturing", location: "Test", size: "1-10" } });
  const user = await db.user.create({ data: { companyId: company.id, name: "Local Admin", email: "local-admin@example.test", passwordHash: "$argon2id$test", role: "COMPANY_ADMIN", status: "ACTIVE" } });
  const report = await db.report.create({ data: { companyId: company.id, createdById: user.id, type: "energy", periodStart: "2026-01", periodEnd: "2026-01", scopes: "1,2,3", title: "Local report", content: "{}" } });
  const loaded = await db.report.findUnique({ where: { id: report.id }, include: { company: true, createdBy: true } });
  assert.equal(loaded?.company.id, company.id);
  assert.equal(loaded?.createdBy.id, user.id);
  assert.equal(loaded?.createdBy.email, user.email);
});

test("SQLite enforces unique email and transactions roll back dependent writes", async () => {
  const before = await db.company.count();
  const company = await db.company.findUniqueOrThrow({ where: { name: "Local test company" } });
  await assert.rejects(db.user.create({ data: { companyId: company.id, name: "Duplicate", email: "local-admin@example.test", role: "VIEWER" } }), { code: "P2002" });
  await assert.rejects(db.$transaction(async (tx) => {
    const created = await tx.company.create({ data: { name: "Rolled back company", industry: "Test", location: "Test", size: "1-10" } });
    await tx.user.create({ data: { companyId: created.id, name: "Duplicate", email: "local-admin@example.test", role: "VIEWER" } });
  }), { code: "P2002" });
  assert.equal(await db.company.count(), before);
});

test("local sessions persist only a token digest and can be revoked", async () => {
  const user = await db.user.findUniqueOrThrow({ where: { email: "local-admin@example.test" } });
  const rawToken = "opaque-session-token-that-is-never-stored";
  const tokenHash = (await import("node:crypto")).createHash("sha256").update(rawToken).digest("hex");
  await db.localSession.create({ data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 60_000), absoluteExpiresAt: new Date(Date.now() + 86_400_000), maxAge: 60 } });
  const stored = await db.localSession.findUniqueOrThrow({ where: { tokenHash } });
  assert.equal(stored.tokenHash, tokenHash);
  assert.notEqual(stored.tokenHash, rawToken);
  await db.localSession.deleteMany({ where: { tokenHash } });
  assert.equal(await db.localSession.findUnique({ where: { tokenHash } }), null);
});
