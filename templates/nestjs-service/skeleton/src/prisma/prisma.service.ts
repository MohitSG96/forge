import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { CONFIG } from '../config.module.js';
import type { Config } from '../config.js';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly configured: boolean;

  constructor(@Inject(CONFIG) config: Config) {
    super({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
    this.configured = config.DATABASE_URL !== undefined;
  }

  /** Readiness check: resolves when the database answers within the timeout. */
  async ping(timeoutMs = 2000): Promise<void> {
    if (!this.configured) return;
    await Promise.race([
      this.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('database ping timed out')), timeoutMs).unref(),
      ),
    ]);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
