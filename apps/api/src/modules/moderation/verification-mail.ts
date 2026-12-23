import type { VerificationDecision } from '@marketplace/contracts';
import type { MailMessage } from '../mail/index.js';

/** Aviso a los propietarios (documento 05, F4). */
export function verificationMail(
  to: string,
  origin: string,
  businessName: string,
  input: VerificationDecision,
): MailMessage {
  // En una sola línea no puede imitar el resto del mensaje.
  const name = `«${businessName.replace(/\s+/g, ' ')}»`;
  const [subject, body] =
    input.decision === 'APPROVE'
      ? ['Verificamos tu negocio', `Verificamos los datos de ${name}. Ya puedes publicar.`]
      : input.decision === 'REJECT'
        ? [
            'No pudimos verificar tu negocio',
            `No pudimos verificar ${name}. Motivo:\n\n${input.message}\n\nPuedes corregirlo y enviarlo de nuevo.`,
          ]
        : [
            'Falta información para verificar tu negocio',
            `Para verificar ${name} necesitamos lo siguiente:\n\n${input.message}\n\nCuando lo corrijas, envíalo de nuevo desde el panel.`,
          ];
  return { to, subject, text: `${body}\n\n${origin}/panel\n\nMarketplace Neiva` };
}
