import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { prismaItemStore, type ItemStore } from './items/store.js';

export interface Database {
  items: ItemStore;
  /** Readiness check: resolves when PostgreSQL answers within the timeout. */
  ping(): Promise<void>;
  close(): Promise<void>;
}

export function connectDatabase(url: string | undefined, pingTimeoutMs = 2000): Database {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  return {
    items: prismaItemStore(prisma),
    async ping() {
      if (url === undefined) return;
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('database ping timed out')), pingTimeoutMs).unref(),
        ),
      ]);
    },
    close: () => prisma.$disconnect(),
  };
}
