import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_MAX_AGE, signToken } from "./crypto";

export async function setSessionCookie(
  user: { id: string; companyId: string; role: string },
  maxAge = SESSION_MAX_AGE,
) {
  const token = signToken({ sub: user.id, companyId: user.companyId, role: user.role }, maxAge);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: process.env.NODE_ENV === "production",
  });
}
