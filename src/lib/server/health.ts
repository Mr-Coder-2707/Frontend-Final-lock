export type HealthDeps = {
  pingDatabase: () => Promise<void>;
  checkSchemaReady: () => Promise<void>;
  isAuthConfigured: () => boolean;
  isAdminAuthConfigured: () => boolean;
  isAiConfigured: () => boolean;
};

export async function evaluateHealth(deps: HealthDeps) {
  let dbConnected = false;
  let schemaReady = false;

  try {
    await deps.pingDatabase();
    dbConnected = true;
    await deps.checkSchemaReady();
    schemaReady = true;
  } catch (error) {
    console.error(
      "[health] database check failed:",
      error instanceof Error ? error.name : "unknown error",
    );
  }

  const authConfigured = deps.isAuthConfigured();
  const adminConfigured = deps.isAdminAuthConfigured();
  const aiConfigured = deps.isAiConfigured();
  const ok = dbConnected && schemaReady;

  return {
    status: ok ? 200 : 503,
    body: {
      ok,
      status: ok ? "ok" : "unavailable",
      app: { status: "ok" },
      checks: {
        database: { connected: dbConnected, schemaReady },
        auth: { configured: authConfigured, adminConfigured },
        ai: { configured: aiConfigured },
      },
    },
  };
}
