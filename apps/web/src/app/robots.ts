import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { siteUrl } from '@/lib/site';

/**
 * Antes del lanzamiento no se bloquea el rastreo: un buscador solo obedece el «no indexar» de cada
 * página si puede leerla.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const site = siteUrl();
  return {
    rules: { userAgent: '*', disallow: ['/api/', '/admin', '/cuenta', '/panel'] },
    ...(site && { sitemap: `${site}/sitemap.xml` }),
  };
}
