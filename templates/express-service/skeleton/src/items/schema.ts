import { z } from 'zod';

/** Request body for creating or renaming an item. */
export const ItemInput = z
  .object({
    name: z.string().trim().min(1).max(200).describe('Display name'),
  })
  .meta({ id: 'ItemInput' });

export type ItemInput = z.infer<typeof ItemInput>;

/** An item as returned by the API (documentation only; responses are not validated). */
export const Item = z
  .object({
    id: z.string().meta({ format: 'uuid' }),
    name: z.string(),
    createdAt: z.string().meta({ format: 'date-time' }),
    updatedAt: z.string().meta({ format: 'date-time' }),
  })
  .meta({ id: 'Item' });

export const ItemList = z.array(Item);
