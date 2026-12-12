import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { hushPrisma?: PrismaClient };

export const prisma =
  globalForPrisma.hushPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.hushPrisma = prisma;
