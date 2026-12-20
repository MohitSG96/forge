import { Router, type Request } from 'express';
import type { z } from 'zod';
import { requireRole } from '../auth/middleware.js';
import type { TokenVerifier } from '../auth/jwt.js';
import { HttpError } from '../http-error.js';
import { roles } from '../service.js';
import { ItemInput } from './schema.js';
import type { ItemStore } from './store.js';

type ById = { id: string };

/** Example resource. Replace it with your own; keep full paths so metrics see the route template. */
export function itemsRouter(store: ItemStore, verifyToken: TokenVerifier): Router {
  const router = Router();
  const canRead = requireRole(verifyToken, roles.read);
  const canWrite = requireRole(verifyToken, roles.write);

  router.get('/items', canRead, async (_req, res) => {
    res.json(await store.list());
  });

  router.get('/items/:id', canRead, async (req: Request<ById>, res) => {
    const item = await store.get(req.params.id);
    if (!item) throw notFound(req.params.id);
    res.json(item);
  });

  router.post('/items', canWrite, async (req, res) => {
    res.status(201).json(await store.create(parse(ItemInput, req.body)));
  });

  router.put('/items/:id', canWrite, async (req: Request<ById>, res) => {
    const item = await store.update(req.params.id, parse(ItemInput, req.body));
    if (!item) throw notFound(req.params.id);
    res.json(item);
  });

  router.delete('/items/:id', canWrite, async (req: Request<ById>, res) => {
    if (!(await store.remove(req.params.id))) throw notFound(req.params.id);
    res.status(204).end();
  });

  return router;
}

const notFound = (id: string) => new HttpError(404, `Item ${id} not found`);

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const messages = result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
    throw new HttpError(400, 'Validation failed', messages);
  }
  return result.data;
}
