import type { SupportedLocale } from "../i18n/locales.ts";

export type CallbackFlow = "signup" | "recovery";
export type CallbackIdentity = { id: string; email_confirmed_at?: string | null };
export type CallbackProfile = {
  id: string;
  companyId: string;
  role: string;
  status: string;
};

export type CallbackDeps = {
  verifyTokenHash: (tokenHash: string, type: "signup" | "recovery") => Promise<{
    user: CallbackIdentity | null;
    error: unknown | null;
  }>;
  exchangeCode: (code: string) => Promise<{
    user: CallbackIdentity | null;
    error: unknown | null;
  }>;
  findProfile: (authUserId: string) => Promise<CallbackProfile | null>;
  activateCompanyAdmin: (profile: CallbackProfile) => Promise<CallbackProfile | null>;
  setSession: (profile: CallbackProfile) => Promise<void>;
  setRecoveryGrant: (authUserId: string) => Promise<void>;
};

export type CallbackResult =
  | { outcome: "confirmed"; locale: SupportedLocale }
  | { outcome: "recovery"; locale: SupportedLocale }
  | { outcome: "pending"; locale: SupportedLocale }
  | { outcome: "invalid"; locale: SupportedLocale };

export async function processAuthCallback(
  input: {
    flow: CallbackFlow;
    locale: SupportedLocale;
    tokenHash?: string;
    code?: string;
  },
  deps: CallbackDeps,
): Promise<CallbackResult> {
  if (Boolean(input.tokenHash) === Boolean(input.code)) {
    return { outcome: "invalid", locale: input.locale };
  }

  let verified: { user: CallbackIdentity | null; error: unknown | null };
  try {
    verified = input.tokenHash
      ? await deps.verifyTokenHash(input.tokenHash, input.flow === "recovery" ? "recovery" : "signup")
      : await deps.exchangeCode(input.code!);
  } catch {
    return { outcome: "invalid", locale: input.locale };
  }
  const identity = verified.user;
  if (verified.error || !identity?.id || !identity.email_confirmed_at) {
    return { outcome: "invalid", locale: input.locale };
  }

  let profile: CallbackProfile | null;
  try {
    profile = await deps.findProfile(identity.id);
  } catch {
    return { outcome: "invalid", locale: input.locale };
  }
  if (!profile || profile.status === "INACTIVE") {
    return { outcome: "invalid", locale: input.locale };
  }

  if (input.flow === "recovery") {
    await deps.setRecoveryGrant(identity.id);
    return { outcome: "recovery", locale: input.locale };
  }

  if (profile.status === "PENDING" && profile.role === "COMPANY_ADMIN") {
    profile = await deps.activateCompanyAdmin(profile);
  }
  if (!profile || profile.status !== "ACTIVE") {
    return { outcome: "pending", locale: input.locale };
  }
  await deps.setSession(profile);
  return { outcome: "confirmed", locale: input.locale };
}

