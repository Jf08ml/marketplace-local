import { STATUS_CODES } from 'node:http';
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** Convierte cualquier error en application/problem+json, sin revelar detalles internos. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    if (status >= 500) this.logger.error(error);
    if (status === 429) {
      const retryAfter = clientDetails(error).retryAfter;
      if (typeof retryAfter === 'number') response.setHeader('Retry-After', String(retryAfter));
    }
    if (response.headersSent) {
      response.end();
      return;
    }
    response
      .status(status)
      .type('application/problem+json')
      .send({
        type: 'about:blank',
        title: STATUS_CODES[status] ?? 'Error',
        status,
        // Un 503 siempre lo lanza la API a propósito, con un texto para quien la usa.
        ...((status < 500 || status === 503) && clientDetails(error)),
        requestId: request.id,
      });
  }
}

/** Solo lo que la API preparó para el cliente: mensaje, campos y espera. */
function clientDetails(error: unknown): {
  detail?: string;
  fields?: string[];
  retryAfter?: number;
} {
  if (!(error instanceof HttpException)) return {};
  const body = error.getResponse();
  if (typeof body === 'string') return { detail: body };
  const { message, fields, retryAfter } = body as Record<string, unknown>;
  return {
    detail: typeof message === 'string' ? message : error.message,
    ...(Array.isArray(fields) && { fields: fields as string[] }),
    ...(typeof retryAfter === 'number' && { retryAfter }),
  };
}
