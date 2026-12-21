import { Global, Inject, Injectable, Module } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ENV, type Env } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Envío de correo. Las pruebas lo sustituyen por una bandeja en memoria. */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

@Injectable()
export class SmtpMailer extends Mailer {
  private readonly transport;
  private readonly from: string;

  constructor(@Inject(ENV) env: Env) {
    super();
    this.transport = nodemailer.createTransport(env.SMTP_URL);
    this.from = env.MAIL_FROM;
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message });
  }
}

@Global()
@Module({ providers: [{ provide: Mailer, useClass: SmtpMailer }], exports: [Mailer] })
export class MailModule {}
