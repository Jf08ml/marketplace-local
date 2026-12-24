import type { ModerateInput, ModerationTarget } from '@marketplace/contracts';
import type { MailMessage } from '../mail/index.js';

const KIND: Record<ModerationTarget, string> = {
  LISTING: 'la publicación',
  BUSINESS: 'el negocio',
  ORGANIZATION: 'la organización',
};

/** Aviso a los propietarios (documento 05, F13). No dice si hubo un reporte ni de quién. */
export function suspensionMail(
  to: string,
  origin: string,
  type: ModerationTarget,
  name: string,
  { action, reason }: ModerateInput,
): MailMessage {
  // En una sola línea no puede imitar el resto del mensaje.
  const target = `${KIND[type]} «${name.replace(/\s+/g, ' ')}»`;
  const [subject, body] =
    action === 'SUSPEND'
      ? [
          `Suspendimos ${KIND[type]}`,
          `Suspendimos ${target}. Ya no se ve en el marketplace. Motivo:\n\n${reason}`,
        ]
      : [`Restauramos ${KIND[type]}`, `Restauramos ${target}. Terminó la suspensión.`];
  return { to, subject, text: `${body}\n\n${origin}/panel\n\nMarketplace Neiva` };
}
