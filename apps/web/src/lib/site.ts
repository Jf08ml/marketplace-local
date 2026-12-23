import type { Metadata } from 'next';

/**
 * Dirección pública definitiva, sin barra final. Mientras `SITE_URL` no exista (desarrollo y
 * staging, con nombre y contenido provisionales) ninguna página se indexa.
 */
export function siteUrl(): string | null {
  return process.env.SITE_URL?.replace(/\/+$/, '') || null;
}

/** Metadatos de una página pública. Léelos en cada visita, no al compilar. */
export function publicMetadata({
  title,
  description,
  path,
  image,
  index = true,
}: {
  title?: string;
  description?: string;
  path: string;
  image?: string;
  index?: boolean;
}): Metadata {
  const site = siteUrl();
  return {
    ...(title && { title }),
    ...(description && { description }),
    robots: { index: index && site !== null, follow: site !== null },
    ...(site && { alternates: { canonical: site + path } }),
    openGraph: { title, description, ...(image && { images: [image] }) },
  };
}

/** Primera parte de un texto largo, en una línea, para la descripción de la página. */
export function excerpt(text: string, max = 155): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max)}…`;
}
