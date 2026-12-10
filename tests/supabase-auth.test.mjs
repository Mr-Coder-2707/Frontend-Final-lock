import test from "node:test";
import assert from "node:assert/strict";
import { mapSupabaseAuthError } from "../src/lib/auth/supabase-errors.ts";

test("Supabase duplicate-account errors map to the registration conflict", () => {
  assert.deepEqual(mapSupabaseAuthError({ code: "user_already_exists" }), {
    status: 409,
    code: "EMAIL_TAKEN",
  });
});

test("Supabase email confirmation is surfaced as a sign-in-specific error", () => {
  assert.deepEqual(mapSupabaseAuthError({ code: "email_not_confirmed" }), {
    status: 403,
    code: "EMAIL_NOT_CONFIRMED",
  });
});

test("Supabase rate limits remain rate-limit errors", () => {
  assert.deepEqual(mapSupabaseAuthError({ status: 429 }), {
    status: 429,
    code: "RATE_LIMITED",
  });
});
