import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_MAX_AGE, sessionCookieOptions, signToken } from "./crypto";

export { sessionCookieOptions };

export async function setSessionCookie(
  user: { id: string; companyId: string; role: string },
  maxAge = SESSION_MAX_AGE,
  options?: { absExp?: number; windowMaxAge?: number },
) {
  const token = signToken(
    {
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      ...(options?.absExp !== undefined ? { absExp: options.absExp } : {}),
      ...(options?.windowMaxAge !== undefined ? { maxAge: options.windowMaxAge } : {}),
    },
    maxAge,
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
}
