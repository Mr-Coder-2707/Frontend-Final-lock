import { AuthModeConfigurationError } from "./mode.ts";

export function createWithSession<TUser>(
  resolveUser: () => Promise<TUser | null>,
) {
  return async function withSession(
    handler: (user: TUser) => Promise<Response>,
  ): Promise<Response> {
    let user: TUser | null;
    try {
      user = await resolveUser();
    } catch (error) {
      if (error instanceof AuthModeConfigurationError) {
        return Response.json({ error: error.code }, { status: 503 });
      }
      console.error(
        "[api] session lookup failed:",
        error instanceof Error ? error.name : "unknown error",
      );
      return Response.json({ error: "DATABASE_UNAVAILABLE" }, { status: 503 });
    }
    if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
    try {
      return await handler(user);
    } catch (error) {
      console.error(
        "[api] handler error:",
        error instanceof Error ? error.name : "unknown error",
      );
      return Response.json({ error: "INTERNAL_ERROR" }, { status: 500 });
    }
  };
}
