import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Unset during `prisma generate` (install, CI, image build); required by migrate commands.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
