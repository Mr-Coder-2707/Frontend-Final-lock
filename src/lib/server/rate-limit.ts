import { db } from "@/lib/db";

/** Persistent fixed-window limit stored in the application's PostgreSQL database. */
export async function consumeRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const now = new Date();
    const current = await tx.apiRateLimit.findUnique({ where: { key } });
    if (!current || now.getTime() - current.windowStart.getTime() >= windowMs) {
      await tx.apiRateLimit.upsert({
        where: { key },
        create: { key, windowStart: now, requestCount: 1 },
        update: { windowStart: now, requestCount: 1 },
      });
      return true;
    }
    if (current.requestCount >= limit) return false;
    await tx.apiRateLimit.update({ where: { key }, data: { requestCount: { increment: 1 } } });
    return true;
  });
}
