import { NotFoundException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

export const isUuid = (value: unknown): value is string => z.guid().safeParse(value).success;

/** Un identificador mal escrito responde igual que uno inexistente. */
export class UuidPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isUuid(value)) throw new NotFoundException('No encontramos lo que buscas.');
    return value;
  }
}
