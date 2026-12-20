import { randomUUID } from 'node:crypto';
import { Prisma } from '../../src/generated/prisma/client.js';

interface StoredItem {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

const notFound = () =>
  new Prisma.PrismaClientKnownRequestError('Record not found', {
    code: 'P2025',
    clientVersion: Prisma.prismaVersion.client,
  });

/** In-memory stand-in for PrismaService covering what the app uses. No database needed. */
export function createFakePrisma() {
  const rows = new Map<string, StoredItem>();
  return {
    healthy: true,
    ping() {
      return this.healthy ? Promise.resolve() : Promise.reject(new Error('connection refused'));
    },
    item: {
      findMany: () => Promise.resolve([...rows.values()]),
      findUnique: ({ where }: { where: { id: string } }) => Promise.resolve(rows.get(where.id) ?? null),
      create: ({ data }: { data: { name: string } }) => {
        const now = new Date();
        const row = { id: randomUUID(), name: data.name, createdAt: now, updatedAt: now };
        rows.set(row.id, row);
        return Promise.resolve(row);
      },
      update: ({ where, data }: { where: { id: string }; data: { name: string } }) => {
        const row = rows.get(where.id);
        if (!row) return Promise.reject(notFound());
        const updated = { ...row, ...data, updatedAt: new Date() };
        rows.set(row.id, updated);
        return Promise.resolve(updated);
      },
      delete: ({ where }: { where: { id: string } }) => {
        const row = rows.get(where.id);
        if (!row) return Promise.reject(notFound());
        rows.delete(where.id);
        return Promise.resolve(row);
      },
    },
    $disconnect: () => Promise.resolve(),
  };
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;
