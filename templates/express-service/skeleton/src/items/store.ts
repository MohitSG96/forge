import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import type { ItemInput } from './schema.js';

export interface ItemRecord {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Persistence for the example resource; tests use an in-memory implementation. */
export interface ItemStore {
  list(): Promise<ItemRecord[]>;
  get(id: string): Promise<ItemRecord | undefined>;
  create(input: ItemInput): Promise<ItemRecord>;
  /** undefined when the item does not exist */
  update(id: string, input: ItemInput): Promise<ItemRecord | undefined>;
  /** false when the item does not exist */
  remove(id: string): Promise<boolean>;
}

export function prismaItemStore(prisma: PrismaClient): ItemStore {
  return {
    list: () => prisma.item.findMany({ orderBy: { createdAt: 'asc' }, take: 100 }),
    get: async (id) => (await prisma.item.findUnique({ where: { id } })) ?? undefined,
    create: (input) => prisma.item.create({ data: input }),
    update: (id, input) => orMissing(prisma.item.update({ where: { id }, data: input })),
    remove: async (id) => (await orMissing(prisma.item.delete({ where: { id } }))) !== undefined,
  };
}

/** Prisma rejects update/delete of a missing row with P2025; turn that into undefined. */
async function orMissing<T>(query: Promise<T>): Promise<T | undefined> {
  try {
    return await query;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return undefined;
    }
    throw error;
  }
}
