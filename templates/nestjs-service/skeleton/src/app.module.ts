import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AuthGuard } from './auth/auth.guard.js';
import { createTokenVerifier } from './auth/jwt.js';
import { TOKEN_VERIFIER } from './auth/roles.js';
import { CONFIG, ConfigModule } from './config.module.js';
import type { Config } from './config.js';
import { HealthController } from './health/health.controller.js';
import { ItemsModule } from './items/items.module.js';
import { createLogger, httpLoggerOptions } from './logger.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: Config) => ({
        pinoHttp: httpLoggerOptions(createLogger(config.LOG_LEVEL)),
      }),
    }),
    PrismaModule,
    ItemsModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: TOKEN_VERIFIER,
      inject: [CONFIG],
      useFactory: (config: Config) =>
        createTokenVerifier({ issuerUrl: config.OIDC_ISSUER_URL, audience: config.OIDC_AUDIENCE }),
    },
    // Every route needs a valid token unless it is marked @Public().
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
