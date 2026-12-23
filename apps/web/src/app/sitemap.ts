import type { PublicPages } from '@marketplace/contracts';
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { publicGet } from '@/lib/public-api';
import { siteUrl } from '@/lib/site';

/** Solo páginas con contenido. Vacío mientras el sitio no se indexe. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const site = siteUrl();
  if (!site) return [];
  const pages = await publicGet<PublicPages>('pages', 300);
  if (!pages) throw new Error('La API no entregó las páginas públicas.');
  return [
    '/',
    ...pages.categories.map(({ city, category }) => `/${city}/${category}`),
    ...pages.businesses.map((slug) => `/negocio/${slug}`),
    ...pages.listings.map((slug) => `/p/${slug}`),
  ].map((path) => ({ url: site + path }));
}
