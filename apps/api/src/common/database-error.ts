import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  type HttpException,
} from '@nestjs/common';

/** Errores que las funciones SQL lanzan a propósito. El mensaje de la base es un código. */
const EXCEPTIONS: Record<string, new (message: string) => HttpException> = {
  MP400: BadRequestException,
  MP403: ForbiddenException,
  MP404: NotFoundException,
  MP409: ConflictException,
};

/**
 * Convierte un error previsto de la base en respuesta HTTP con el texto del módulo.
 * Cualquier otro se devuelve intacto y termina en 500 sin detalles.
 */
export function translateDatabaseError(error: unknown, messages: Record<string, string>): unknown {
  const cause = (error as { cause?: { code?: string; message?: string } } | null)?.cause;
  const Exception = cause?.code ? EXCEPTIONS[cause.code] : undefined;
  const message = cause?.message ? messages[cause.message] : undefined;
  return Exception && message ? new Exception(message) : error;
}

/** Nombre de la regla que impidió guardar, para dar un mensaje concreto. */
export function violatedConstraint(error: unknown): string | undefined {
  return (error as { cause?: { constraint?: string } } | null)?.cause?.constraint;
}
