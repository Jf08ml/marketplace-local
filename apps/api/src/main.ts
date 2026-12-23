import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { configureApp } from './configure-app.js';
import { JobRunner } from './modules/jobs/index.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
configureApp(app);
const env = app.get<Env>(ENV);
await app.listen(env.API_PORT);
if (env.WORKER_IN_API) app.get(JobRunner).start();
