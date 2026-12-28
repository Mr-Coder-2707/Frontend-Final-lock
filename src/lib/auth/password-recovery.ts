import crypto from "node:crypto";

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  }
  return secret;
}

export function signPasswordRecoveryGrant(
  authUserId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ purpose: "password-recovery", sub: authUserId, iat: nowSeconds, exp: nowSeconds + 600 }),
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", getSigningSecret()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

export function verifyPasswordRecoveryGrant(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string | null {
  try {
    const [header, body, signature, extra] = token.split(".");
    if (!header || !body || !signature || extra) return null;
    const expected = crypto.createHmac("sha256", getSigningSecret()).update(`${header}.${body}`).digest("base64url");
    const actualBytes = Buffer.from(signature);
    const expectedBytes = Buffer.from(expected);
    if (actualBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(actualBytes, expectedBytes)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    if (
      payload.purpose !== "password-recovery" ||
      typeof payload.sub !== "string" ||
      !payload.sub ||
      typeof payload.exp !== "number" ||
      payload.exp <= nowSeconds ||
      typeof payload.iat !== "number" ||
      payload.iat > nowSeconds
    ) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

