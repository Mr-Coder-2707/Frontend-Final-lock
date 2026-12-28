import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = await readFile(path.join(root, "prisma", "schema.prisma"), "utf8");
const migrationDirectory = path.join(root, "prisma", "migrations");
const migrationFiles = await Promise.all((await readdir(migrationDirectory, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => readFile(path.join(migrationDirectory, entry.name, "migration.sql"), "utf8")));
const migration = migrationFiles.join("\n");

test("all Prisma tables and migration metadata deny direct public access by default", () => {
  const models = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map(([, name]) => name);
  assert.ok(models.length > 0, "Prisma schema should define application tables");

  for (const model of models) {
    assert.match(
      migration,
      new RegExp(`ALTER TABLE public\\."${model}" ENABLE ROW LEVEL SECURITY;`),
      `${model} should have row-level security enabled`,
    );
  }
  assert.match(migration, /ALTER TABLE public\."_prisma_migrations" ENABLE ROW LEVEL SECURITY;/);
});
