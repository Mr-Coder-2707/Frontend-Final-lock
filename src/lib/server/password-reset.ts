export type PasswordResetResult = "updated" | "invalid" | "failed";

export async function finishPasswordReset(
  grant: string | undefined,
  password: string,
  deps: {
    verifyGrant: (token: string) => string | null;
    updatePassword: (authUserId: string, nextPassword: string) => Promise<boolean>;
  },
): Promise<PasswordResetResult> {
  if (!grant) return "invalid";
  const authUserId = deps.verifyGrant(grant);
  if (!authUserId) return "invalid";
  try {
    return (await deps.updatePassword(authUserId, password)) ? "updated" : "failed";
  } catch {
    return "failed";
  }
}

