import { PrismaClient } from '@prisma/client'
import { PrismaClient as LocalPrismaClient } from '../../.prisma-client/local'
import { getAuthModeStatus } from '@/lib/auth/mode'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  localPrisma: LocalPrismaClient | undefined
}

const postgresDb =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error"] : ["query", "warn", "error"],
  })

const localDbInstance = globalForPrisma.localPrisma ?? new LocalPrismaClient({
  log: process.env.NODE_ENV === "production" ? ["error"] : ["warn", "error"],
});

globalForPrisma.prisma = postgresDb
globalForPrisma.localPrisma = localDbInstance

export const localDb = localDbInstance;
export const db = (getAuthModeStatus().mode === "local" ? localDbInstance : postgresDb) as unknown as PrismaClient;
