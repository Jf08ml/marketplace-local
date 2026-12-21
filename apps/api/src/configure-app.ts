import type { NestExpressApplication } from '@nestjs/platform-express';

/** Configuración compartida por el servidor y las pruebas. */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  app.disable('x-powered-by');
  app.enableShutdownHooks();
}
