import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Valida el cuerpo. El error indica los campos, nunca los valores recibidos. */
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const fields = [
        ...new Set(result.error.issues.map((issue) => issue.path.join('.') || '(cuerpo)')),
      ];
      throw new BadRequestException({ message: 'Revisa los datos enviados.', fields });
    }
    return result.data;
  }
}
