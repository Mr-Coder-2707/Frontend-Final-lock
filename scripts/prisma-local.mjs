import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const prismaCli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));

function readLocalDatabaseUrl(file) {
  try {
    const line = readFileSync(file, "utf8").split(/\r?\n/).find((entry) => /^\s*LOCAL_DATABASE_URL\s*=/.test(entry));
    if (!line) return undefined;
    const value = line.slice(line.indexOf("=") + 1).trim();
    return value.replace(/^(["'])(.*)\1$/, "$2");
  } catch {
    return undefined;
  }
}

const env = {
  ...process.env,
  // Prisma 6.19's Windows SQLite schema engine otherwise exits without a
  // diagnostic in this runtime; info logging keeps migrations reliable.
  RUST_LOG: process.env.RUST_LOG || "info",
  LOCAL_DATABASE_URL: process.env.LOCAL_DATABASE_URL || readLocalDatabaseUrl(".env.local") || readLocalDatabaseUrl(".env") || "file:./local.db",
};
const args = process.argv.slice(2);
if (!args.length || !["validate", "dev", "deploy"].includes(args[0])) {
  throw new Error("Usage: node scripts/prisma-local.mjs <validate|dev|deploy>");
}
const command = args[0];
const prismaArgs = command === "validate"
  ? ["validate", "--schema", "prisma/local/schema.prisma", ...args.slice(1)]
  : ["migrate", command, "--config", "prisma/local/prisma.config.ts", ...args.slice(1)];
const result = spawnSync(process.execPath, [prismaCli, ...prismaArgs], { stdio: "inherit", env });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
