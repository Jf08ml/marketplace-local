import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { TrackPath } from '@/features/marketplace/record-visit';
import { SiteFooter, SiteHeader } from '@/features/layout/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Marketplace Neiva', template: '%s · Marketplace Neiva' },
  description: 'Productos y servicios de negocios de Neiva.',
  // Solo se indexan las páginas públicas que lo piden con `publicMetadata`.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#175c40', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:rounded-lg focus:bg-white focus:p-3"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido" className="flex-1">
          {children}
        </main>
        <TrackPath />
        <SiteFooter />
      </body>
    </html>
  );
}
