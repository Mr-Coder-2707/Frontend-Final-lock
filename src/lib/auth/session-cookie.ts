import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { localDb } from "@/lib/db";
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

export async function setLocalSessionCookie(
  user: { id: string; companyId: string; role: string },
  maxAge = SESSION_MAX_AGE,
) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const absoluteMaxAge = maxAge > SESSION_MAX_AGE ? 90 * 24 * 60 * 60 : 30 * 24 * 60 * 60;
  await localDb.localSession.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      expiresAt: new Date(now.getTime() + maxAge * 1000),
      absoluteExpiresAt: new Date(now.getTime() + absoluteMaxAge * 1000),
      maxAge,
    },
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
}

export async function revokeLocalSessionCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await localDb.localSession.deleteMany({ where: { tokenHash } });
  }
  cookieStore.set(SESSION_COOKIE, "", sessionCookieOptions(0));
}
