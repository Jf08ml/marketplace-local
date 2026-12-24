import { Logger } from '@nestjs/common';
import type { Mailer, MailMessage } from '../mail/index.js';

const logger = new Logger('ModerationMail');

/** La decisión ya está guardada: si el correo falla, solo se informa a quien decidió. */
export async function notifyOwners(mailer: Mailer, messages: MailMessage[]) {
  const sent = await Promise.allSettled(messages.map((message) => mailer.send(message)));
  for (const result of sent) {
    // Sin destinatario en el registro.
    if (result.status === 'rejected') {
      logger.error(`No se pudo avisar una decisión: ${(result.reason as Error).message}`);
    }
  }
  return { notified: sent.some(({ status }) => status === 'fulfilled') };
}
