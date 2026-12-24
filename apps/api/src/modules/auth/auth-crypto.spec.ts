import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  backupCodes,
  base32Decode,
  base32Encode,
  decrypt,
  encrypt,
  hashToken,
  randomToken,
  totpCode,
  verifyTotp,
} from './auth-crypto.js';

// Vectores del RFC 6238 (SHA-1), recortados a 8 dígitos.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const RFC_VECTORS: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
];

describe('TOTP', () => {
  it.each(RFC_VECTORS)('coincide con el RFC 6238 en t=%i', (seconds, expected) => {
    expect(totpCode(RFC_SECRET, Math.floor(seconds / 30), 8)).toBe(expected);
  });

  it('acepta un intervalo de desfase y rechaza códigos reutilizados', () => {
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    const previous = totpCode(RFC_SECRET, step - 1);
    expect(verifyTotp(RFC_SECRET, previous, null, now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, previous, step - 1, now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 2), null, now)).toBeNull();
  });

  it('codifica y decodifica Base32', () => {
    const data = randomBytes(20);
    expect(base32Decode(base32Encode(data)).equals(data)).toBe(true);
  });
});

describe('secretos', () => {
  const key = randomBytes(32);

  it('cifra y detecta alteraciones', () => {
    const sealed = encrypt('JBSWY3DPEHPK3PXP', key);
    expect(decrypt(sealed, key)).toBe('JBSWY3DPEHPK3PXP');
    // Cambia un bit de cada parte. Cambiar letras no basta: las últimas pueden dar los mismos bytes.
    const parts = sealed.split('.');
    for (const index of [1, 2, 3]) {
      const bytes = Buffer.from(parts[index]!, 'base64url');
      bytes[bytes.length - 1]! ^= 1;
      const tampered = parts.with(index, bytes.toString('base64url')).join('.');
      expect(() => decrypt(tampered, key)).toThrow();
    }
    expect(() => decrypt(sealed, randomBytes(32))).toThrow();
  });

  it('genera tokens únicos y guarda solo su hash', () => {
    const token = randomToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
  });

  it('genera códigos de respaldo distintos', () => {
    const codes = backupCodes();
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);
  });
});
