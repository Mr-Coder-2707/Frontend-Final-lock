import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword, verifyPassword, signToken, verifyToken } from "../src/lib/auth/crypto.ts";

const TEST_SECRET = "test-secret-with-at-least-32-characters";

function signRawPayload(rawBody) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = typeof rawBody === "string"
    ? Buffer.from(rawBody).toString("base64url")
    : Buffer.from(JSON.stringify(rawBody)).toString("base64url");
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

test("Argon2id password hashes verify only the original password and retain legacy scrypt support", async () => {
  const encoded = await hashPassword("correct horse battery staple");
  assert.match(encoded, /^\$argon2id\$v=19\$/);
  assert.equal(await verifyPassword("correct horse battery staple", encoded), true);
  assert.equal(await verifyPassword("wrong password", encoded), false);
  assert.equal(await verifyPassword("anything", "malformed"), false);
  assert.equal(await verifyPassword("correct horse battery staple", "scrypt$abc$not-a-valid-hash"), false);
});

test("session tokens are signed and reject tampering and expiry", () => {
  process.env.AUTH_SECRET = TEST_SECRET;
  const claims = { sub: "user-1", companyId: "company-1", role: "EMPLOYEE" };
  const token = signToken(claims, 60);
  const decoded = verifyToken(token);
  assert.equal(decoded.sub, claims.sub);
  assert.equal(decoded.companyId, claims.companyId);
  assert.equal(decoded.role, claims.role);
  assert.ok(decoded.exp > Math.floor(Date.now() / 1000));
  assert.equal(verifyToken(`${token.slice(0, -1)}x`), null);
  assert.equal(verifyToken(signToken(claims, 0)), null);
});

test("verifyToken rejects extra or missing segments and malformed payloads", () => {
  process.env.AUTH_SECRET = TEST_SECRET;
  const valid = signToken({ sub: "user-1", companyId: "company-1", role: "ANALYST" }, 60);

  assert.equal(verifyToken(`${valid}.extra`), null);
  assert.equal(verifyToken(valid.split(".").slice(0, 2).join(".")), null);
  assert.equal(verifyToken("not-a-jwt"), null);
  assert.equal(verifyToken(signRawPayload("{not-json")), null);
  assert.equal(verifyToken(signRawPayload(["array"])), null);
  assert.equal(verifyToken(signRawPayload(null)), null);
});

test("verifyToken strictly validates required claims and absExp >= exp", () => {
  process.env.AUTH_SECRET = TEST_SECRET;
  const now = Math.floor(Date.now() / 1000);
  const future = now + 3600;

  // Missing or empty required strings
  assert.equal(verifyToken(signRawPayload({ companyId: "c1", role: "ANALYST", exp: future }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "  ", companyId: "c1", role: "ANALYST", exp: future }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", role: "ANALYST", exp: future }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "", role: "ANALYST", exp: future }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", exp: future }), now), null);

  // Invalid exp
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST" }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST", exp: future + 0.5 }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST", exp: -10 }), now), null);

  // Invalid absExp or absExp < exp
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST", exp: future, absExp: future + 0.25 }), now), null);
  assert.equal(verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST", exp: future, absExp: future - 10 }), now), null);

  // Valid legacy token without absExp/iat/maxAge remains accepted
  const legacy = verifyToken(signRawPayload({ sub: "u1", companyId: "c1", role: "ANALYST", exp: future }), now);
  assert.deepEqual(legacy, { sub: "u1", companyId: "c1", role: "ANALYST", exp: future });
});
