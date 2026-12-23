import type { OrganizationRole } from '@marketplace/contracts';
import type { MailMessage } from '../mail/index.js';

const ROLES: Record<OrganizationRole, string> = {
  OWNER: 'propietario',
  ADMIN: 'administrador',
  EMPLOYEE: 'empleado',
};

export function invitationMail(
  to: string,
  origin: string,
  token: string,
  organizationName: string,
  role: OrganizationRole,
): MailMessage {
  // El nombre lo escribe otra persona: en una sola línea no puede imitar el resto del mensaje.
  const name = organizationName.replace(/\s+/g, ' ');
  return {
    to,
    subject: 'Te invitaron a un equipo',
    // El token va después de # para que no llegue a los registros de servidores.
    text: `Te invitaron a unirte al equipo de «${name}» en Marketplace Neiva, con el rol de ${ROLES[role]}.\n\nPara verla abre este enlace. Vence en 7 días:\n\n${origin}/invitacion#token=${token}\n\nNecesitas una cuenta con este mismo correo; si no la tienes, puedes crearla. Si no esperabas esta invitación, ignora este mensaje.\n\nMarketplace Neiva`,
  };
}
