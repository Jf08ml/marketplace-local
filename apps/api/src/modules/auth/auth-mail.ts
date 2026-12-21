import type { MailMessage } from '../mail/mailer.js';

// El token va después de # para que no llegue a registros de servidores ni a la cabecera Referer.
const link = (origin: string, path: string, token: string) => `${origin}${path}#token=${token}`;
const signature = '\n\nSi no fuiste tú, ignora este mensaje.\n\nMarketplace Neiva';

export const authMail = {
  verifyEmail: (to: string, origin: string, token: string): MailMessage => ({
    to,
    subject: 'Confirma tu correo',
    text: `Para activar tu cuenta abre este enlace. Vence en 24 horas y solo sirve una vez:\n\n${link(origin, '/cuenta/verificar', token)}${signature}`,
  }),
  accountExists: (to: string, origin: string): MailMessage => ({
    to,
    subject: 'Intento de registro con tu correo',
    text: `Alguien intentó crear una cuenta con este correo, pero ya tienes una.\n\nPuedes iniciar sesión en ${origin}/ingresar o recuperar tu contraseña en ${origin}/cuenta/recuperar.${signature}`,
  }),
  resetPassword: (to: string, origin: string, token: string): MailMessage => ({
    to,
    subject: 'Restablece tu contraseña',
    text: `Para elegir una contraseña nueva abre este enlace. Vence en 1 hora y solo sirve una vez:\n\n${link(origin, '/cuenta/restablecer', token)}${signature}`,
  }),
  passwordChanged: (to: string): MailMessage => ({
    to,
    subject: 'Tu contraseña cambió',
    text: `La contraseña de tu cuenta se cambió y se cerraron todas las sesiones abiertas.\n\nSi no fuiste tú, recupera tu cuenta de inmediato y escríbenos.\n\nMarketplace Neiva`,
  }),
};
