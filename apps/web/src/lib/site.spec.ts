import { afterEach, describe, expect, it, vi } from 'vitest';
import { excerpt, publicMetadata } from './site';

afterEach(() => vi.unstubAllEnvs());

describe('publicMetadata', () => {
  it('sin SITE_URL nada se indexa ni tiene dirección canónica', () => {
    vi.stubEnv('SITE_URL', '');
    const metadata = publicMetadata({ path: '/p/x' });
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeUndefined();
  });

  it('con SITE_URL se indexa, salvo que la página diga que no', () => {
    vi.stubEnv('SITE_URL', 'https://ejemplo.test/');
    expect(publicMetadata({ path: '/p/x' })).toMatchObject({
      robots: { index: true, follow: true },
      alternates: { canonical: 'https://ejemplo.test/p/x' },
    });
    expect(publicMetadata({ path: '/p/x', index: false }).robots).toEqual({
      index: false,
      follow: true,
    });
  });
});

describe('excerpt', () => {
  it('une las líneas y corta entre palabras', () => {
    expect(excerpt('Uno\n\n dos')).toBe('Uno dos');
    expect(excerpt('uno dos tres', 9)).toBe('uno dos…');
    expect(excerpt('unapalabralarga', 5)).toBe('unapa…');
  });
});
