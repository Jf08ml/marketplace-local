import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';
import { isAllowedRecipient } from './mailer.js';

describe('isAllowedRecipient', () => {
  it('sin lista permite a cualquiera', () => {
    expect(isAllowedRecipient('alguien@correo.com', undefined)).toBe(true);
  });

  it('permite correos exactos y dominios, sin distinguir mayúsculas', () => {
    const allowed = ['ana@correo.com', '@equipo.co'];
    expect(isAllowedRecipient('Ana@Correo.com', allowed)).toBe(true);
    expect(isAllowedRecipient('luis@equipo.co', allowed)).toBe(true);
  });

  it.each(['otra@correo.com', 'luis@sub.equipo.co', 'luis@equipo.co.evil.com'])(
    'rechaza %s',
    (to) => {
      expect(isAllowedRecipient(to, ['ana@correo.com', '@equipo.co'])).toBe(false);
    },
  );
});

describe('MAIL_ALLOWED_RECIPIENTS', () => {
  const url = 'postgresql://rol:secreto@127.0.0.1:5432/base';
  const base = {
    DATABASE_URL_PUBLIC: url,
    DATABASE_URL_USER: url,
    DATABASE_URL_PLATFORM: url,
    DATABASE_URL_WORKER: url,
    DATABASE_URL_AUTH: url,
    AUTH_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    SMTP_URL: 'smtp://127.0.0.1:1025',
    MAIL_FROM: 'Marketplace <no-responder@example.test>',
  };

  it('se lee como lista sin espacios y en minúsculas', () => {
    const env = loadEnv({ ...base, MAIL_ALLOWED_RECIPIENTS: ' Ana@Correo.com , @Equipo.co ,' });
    expect(env.MAIL_ALLOWED_RECIPIENTS).toEqual(['ana@correo.com', '@equipo.co']);
  });

  it('sin la variable no hay lista', () => {
    expect(loadEnv(base).MAIL_ALLOWED_RECIPIENTS).toBeUndefined();
  });
});
