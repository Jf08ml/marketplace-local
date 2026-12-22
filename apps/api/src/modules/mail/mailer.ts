import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ENV, type Env } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** true si la lista permite el destinatario (correo exacto o @dominio). Sin lista, todos. */
export function isAllowedRecipient(to: string, allowed: readonly string[] | undefined): boolean {
  if (!allowed) return true;
  const email = to.trim().toLowerCase();
  const domain = email.slice(email.lastIndexOf('@'));
  return allowed.some((entry) => (entry.startsWith('@') ? entry === domain : entry === email));
}

/** Envío de correo. Las pruebas lo sustituyen por una bandeja en memoria. */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

@Injectable()
export class SmtpMailer extends Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transport;
  private readonly from: string;
  private readonly allowed: readonly string[] | undefined;

  constructor(@Inject(ENV) env: Env) {
    super();
    this.transport = nodemailer.createTransport(env.SMTP_URL);
    this.from = env.MAIL_FROM;
    this.allowed = env.MAIL_ALLOWED_RECIPIENTS;
  }

  async send(message: MailMessage): Promise<void> {
    if (!isAllowedRecipient(message.to, this.allowed)) {
      // Sin el destinatario en el registro.
      this.logger.warn(
        `Correo «${message.subject}» no enviado: destinatario fuera de la lista de staging.`,
      );
      return;
    }
    await this.transport.sendMail({ from: this.from, ...message });
  }
}

@Global()
@Module({ providers: [{ provide: Mailer, useClass: SmtpMailer }], exports: [Mailer] })
export class MailModule {}
