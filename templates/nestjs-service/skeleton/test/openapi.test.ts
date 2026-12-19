import { readFile, writeFile } from 'node:fs/promises';
import request from 'supertest';
import { expect, it } from 'vitest';
import { createTestApp } from './support/app.js';

// openapi.json is committed so the catalog shows the API without calling the service.
// After changing routes or schemas, run `pnpm openapi` to regenerate it.
const file = new URL('../openapi.json', import.meta.url);

it('openapi.json matches the code', async () => {
  const { app, server } = await createTestApp();
  const res = await request(server).get('/openapi.json').expect(200);
  const spec: unknown = res.body;
  await app.close();

  if (process.env.UPDATE_OPENAPI) {
    await writeFile(file, `${JSON.stringify(spec, null, 2)}\n`);
  }
  const committed: unknown = JSON.parse(await readFile(file, 'utf8'));
  expect(committed, 'openapi.json is stale: run `pnpm openapi`').toEqual(spec);
});
