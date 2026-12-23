import { applyDecorators, Body, Query, type INestApplication } from '@nestjs/common';
import { ApiResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodPipe } from './zod.pipe.js';

const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int(),
  detail: z.string().optional(),
  fields: z.array(z.string()).optional(),
  requestId: z.string(),
});

/** Solo para respuestas leídas con acceso público (documento 03, §4). */
export const PUBLIC_CACHE = 'public, max-age=300';

/** Cuerpo validado con Zod y documentado con el mismo esquema. */
export const ZodBody = (schema: z.ZodType) => Body({ schema, pipes: [new ZodPipe(schema)] });

/** Filtros validados con Zod. */
export const ZodQuery = (schema: z.ZodType) => Query({ schema, pipes: [new ZodPipe(schema)] });

/** Documenta la respuesta correcta y los errores previstos. */
export const ApiResult = (status: number, schema: z.ZodType | null, ...errors: number[]) =>
  applyDecorators(
    ApiResponse({ status, ...(schema && { standardSchema: schema }) }),
    ...errors.map((code) =>
      ApiResponse({ status: code, description: 'Problema', standardSchema: problemSchema }),
    ),
  );

/** OpenAPI generado desde los esquemas de `contracts`. */
export function createOpenApiDocument(app: INestApplication) {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Marketplace local').setVersion('1').build(),
  );
}
