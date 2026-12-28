import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const prismaCli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
const env = {
  ...process.env,
  // Generation does not connect to PostgreSQL; these inert process-local
  // defaults let AUTH_MODE=local build without production database secrets.
  DATABASE_URL: process.env.DATABASE_URL || "postgresql://local:local@127.0.0.1:5432/local",
  DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL || "postgresql://local:local@127.0.0.1:5432/local",
  LOCAL_DATABASE_URL: process.env.LOCAL_DATABASE_URL || "file:./local.db",
};

for (const schema of ["prisma/schema.prisma", "prisma/local/schema.prisma"]) {
  const result = spawnSync(process.execPath, [prismaCli, "generate", "--schema", schema], { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
