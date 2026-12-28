const DB_UNAVAILABLE_CODES = new Set(["P1001", "P1002", "P1003", "P1008", "P1017"]);
const DB_SCHEMA_CODES = new Set(["P2021", "P2022"]);

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    return error.code;
  }
  return undefined;
}

export function classifyPrismaError(error: unknown): { status: number; code: string } {
  const code = getErrorCode(error);
  if (code && DB_SCHEMA_CODES.has(code)) {
    return { status: 503, code: "DATABASE_SCHEMA_OUTDATED" };
  }
  if (code && DB_UNAVAILABLE_CODES.has(code)) {
    return { status: 503, code: "DATABASE_UNAVAILABLE" };
  }
  if (code === "P2025") {
    return { status: 404, code: "NOT_FOUND" };
  }
  return { status: 500, code: "INTERNAL_ERROR" };
}

export function handleHardwareDatabaseError(error: unknown, scope: string): Response {
  const { status, code } = classifyPrismaError(error);
  if (process.env.NODE_ENV !== "production") {
    console.error(`[hardware:${scope}]`, error);
  }
  return Response.json({ error: code }, { status });
}
