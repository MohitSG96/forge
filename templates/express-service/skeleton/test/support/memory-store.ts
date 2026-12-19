import { randomUUID } from 'node:crypto';
import type { ItemRecord, ItemStore } from '../../src/items/store.js';

/** In-memory ItemStore and database stand-in. No PostgreSQL needed. */
export function createMemoryDatabase() {
  const rows = new Map<string, ItemRecord>();
  const items: ItemStore = {
    list: () => Promise.resolve([...rows.values()]),
    get: (id) => Promise.resolve(rows.get(id)),
    create: (input) => {
      const now = new Date();
      const row = { id: randomUUID(), ...input, createdAt: now, updatedAt: now };
      rows.set(row.id, row);
      return Promise.resolve(row);
    },
    update: (id, input) => {
      const row = rows.get(id);
      if (!row) return Promise.resolve(undefined);
      const updated = { ...row, ...input, updatedAt: new Date() };
      rows.set(id, updated);
      return Promise.resolve(updated);
    },
    remove: (id) => Promise.resolve(rows.delete(id)),
  };
  return {
    healthy: true,
    items,
    ping() {
      return this.healthy ? Promise.resolve() : Promise.reject(new Error('connection refused'));
    },
  };
}
