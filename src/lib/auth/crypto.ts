import crypto from "crypto";

/**
 * Self-contained auth primitives (no external deps):
 * - scrypt password hashing with per-user salt
 * - HMAC-SHA256 signed session tokens (JWT-style, HS256)
 */

function authSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be configured with at least 32 characters in production.");
  }
  return "local-development-only-secret-change-before-deployment";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [, salt, hash] = stored.split("$");
    if (!salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export type TokenPayload = {
  sub: string; // user id
  companyId: string;
  role: string;
  exp: number;
  iat?: number;
  absExp?: number;
  maxAge?: number;
};

export const SESSION_COOKIE = "carbona_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
export const SESSION_MAX_AGE_REMEMBER = 60 * 60 * 24 * 30; // 30 days
export const SESSION_ABSOLUTE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const SESSION_ABSOLUTE_MAX_AGE_REMEMBER = 60 * 60 * 24 * 90; // 90 days
export const SESSION_RENEWAL_THRESHOLD_RATIO = 0.5;

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
    secure: process.env.NODE_ENV === "production",
  };
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function signToken(
  payload: Omit<TokenPayload, "exp">,
  maxAgeSeconds: number,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const windowMaxAge = payload.maxAge ?? maxAgeSeconds;
  const defaultAbsMaxAge =
    windowMaxAge > SESSION_MAX_AGE ? SESSION_ABSOLUTE_MAX_AGE_REMEMBER : SESSION_ABSOLUTE_MAX_AGE;
  const absExp = payload.absExp ?? nowSeconds + defaultAbsMaxAge;
  const exp = Math.min(nowSeconds + maxAgeSeconds, absExp);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(
    JSON.stringify({
      ...payload,
      iat: nowSeconds,
      absExp,
      maxAge: windowMaxAge,
      exp,
    }),
  );
  const signature = crypto.createHmac("sha256", authSecret()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function parseTokenPayload(raw: unknown): TokenPayload | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  if (
    !isNonEmptyString(record.sub) ||
    !isNonEmptyString(record.companyId) ||
    !isNonEmptyString(record.role) ||
    !isPositiveInt(record.exp)
  ) {
    return null;
  }
  if (record.absExp !== undefined && !isPositiveInt(record.absExp)) return null;
  if (record.iat !== undefined && !isPositiveInt(record.iat)) return null;
  if (record.maxAge !== undefined && !isPositiveInt(record.maxAge)) return null;
  if (record.absExp !== undefined && record.absExp < record.exp) return null;

  return {
    sub: record.sub,
    companyId: record.companyId,
    role: record.role,
    exp: record.exp,
    ...(record.iat !== undefined ? { iat: record.iat } : {}),
    ...(record.absExp !== undefined ? { absExp: record.absExp } : {}),
    ...(record.maxAge !== undefined ? { maxAge: record.maxAge } : {}),
  };
}

export function verifyToken(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    if (!header || !body || !signature) return null;
    const expected = crypto.createHmac("sha256", authSecret()).update(`${header}.${body}`).digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const raw = JSON.parse(Buffer.from(body, "base64url").toString()) as unknown;
    const payload = parseTokenPayload(raw);
    if (!payload) return null;
    if (payload.exp <= nowSeconds) return null;
    if (payload.absExp !== undefined && payload.absExp <= nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

export function evaluateSessionRenewal(
  payload: TokenPayload,
  nowSeconds = Math.floor(Date.now() / 1000),
): { renew: boolean; nextMaxAge: number; absExp: number; windowMaxAge: number } {
  const windowMaxAge = payload.maxAge ?? SESSION_MAX_AGE;
  const absExp = payload.absExp ?? payload.exp;
  const remaining = payload.exp - nowSeconds;
  const threshold = Math.floor(windowMaxAge * SESSION_RENEWAL_THRESHOLD_RATIO);

  if (remaining <= 0 || remaining >= threshold) {
    return { renew: false, nextMaxAge: Math.max(0, remaining), absExp, windowMaxAge };
  }

  const nextExp = Math.min(nowSeconds + windowMaxAge, absExp);
  if (nextExp <= payload.exp) {
    return { renew: false, nextMaxAge: Math.max(0, remaining), absExp, windowMaxAge };
  }

  return { renew: true, nextMaxAge: nextExp - nowSeconds, absExp, windowMaxAge };
}
