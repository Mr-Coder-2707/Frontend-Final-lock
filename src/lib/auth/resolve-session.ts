import { evaluateSessionRenewal, verifyToken } from "./crypto.ts";

export type ResolveSessionUser = {
  id: string;
  companyId: string;
  role: string;
  status: string;
};

export type ResolveSessionDeps<TUser extends ResolveSessionUser, TSerialized> = {
  getCookieToken: () => Promise<string | undefined>;
  findUserById: (id: string) => Promise<TUser | null>;
  serializeUser: (user: TUser) => TSerialized;
  setSessionCookie: (
    user: { id: string; companyId: string; role: string },
    maxAge: number,
    options?: { absExp?: number; windowMaxAge?: number },
  ) => Promise<void>;
};

export async function resolveSession<TUser extends ResolveSessionUser, TSerialized>(
  deps: ResolveSessionDeps<TUser, TSerialized>,
  options?: { renew?: boolean; nowSeconds?: number },
): Promise<TSerialized | null> {
  const token = await deps.getCookieToken();
  if (!token) return null;

  const payload = verifyToken(token, options?.nowSeconds);
  if (!payload) return null;

  const user = await deps.findUserById(payload.sub);
  if (!user || user.status === "INACTIVE" || user.companyId !== payload.companyId) {
    return null;
  }

  if (options?.renew) {
    const renewal = evaluateSessionRenewal(payload, options?.nowSeconds);
    if (renewal.renew) {
      await deps.setSessionCookie(
        { id: user.id, companyId: user.companyId, role: user.role },
        renewal.nextMaxAge,
        { absExp: renewal.absExp, windowMaxAge: renewal.windowMaxAge },
      );
    }
  }

  return deps.serializeUser(user);
}
