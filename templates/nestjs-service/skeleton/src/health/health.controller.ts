import { Controller, Get, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Logger } from 'nestjs-pino';
import { Public } from '../auth/roles.js';
import { registry } from '../metrics.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Probes and metrics (service contract, "Runtime"). Unauthenticated, not in the OpenAPI document. */
@Public()
@ApiExcludeController()
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {}

  /** Liveness: the process is up. No dependency checks. */
  @Get('healthz')
  healthz() {
    return { status: 'ok' };
  }

  /** Readiness: 503 until the database answers. */
  @Get('readyz')
  async readyz(@Res({ passthrough: true }) res: Response) {
    try {
      await this.prisma.ping();
      return { status: 'ok' };
    } catch (error) {
      this.logger.warn({ err: error }, 'readiness check failed');
      res.status(503);
      return { status: 'unavailable' };
    }
  }

  @Get('metrics')
  async metrics(@Res({ passthrough: true }) res: Response) {
    res.type(registry.contentType);
    return registry.metrics();
  }
}
