import { randomBytes } from 'node:crypto';

const MAX_LENGTH = 60;

/** «Ferretería El Ñandú» queda «ferreteria-el-nandu». Puede quedar vacío. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LENGTH)
    .replace(/^-+|-+$/g, '');
}

/** El primer intento es el nombre limpio; los siguientes añaden un sufijo al azar. */
export function businessSlug(name: string, attempt: number): string {
  const base = slugify(name);
  if (base && attempt === 0) return base;
  return `${base || 'negocio'}-${randomBytes(3).toString('hex')}`;
}

/** Para títulos que se repiten entre negocios: siempre lleva sufijo. */
export const randomSlug = (title: string, fallback: string) =>
  `${slugify(title) || fallback}-${randomBytes(4).toString('hex')}`;
