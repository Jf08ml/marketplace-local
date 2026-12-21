import type { NestExpressApplication } from '@nestjs/platform-express';
import { originGuard } from './common/origin.middleware.js';
import { ENV, type Env } from './config/env.js';

/** Configuración compartida por el servidor y las pruebas. */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  const env = app.get<Env>(ENV);
  app.disable('x-powered-by');
  // Solo se confía en X-Forwarded-For de los proxies declarados.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(originGuard(env.WEB_ORIGIN));
  app.enableShutdownHooks();
}
