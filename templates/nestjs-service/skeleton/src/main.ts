import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { CONFIG } from './config.module.js';
import type { Config } from './config.js';

const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
configureApp(app);
app.enableShutdownHooks();

const { PORT } = app.get<Config>(CONFIG);
await app.listen(PORT);
