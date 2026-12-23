import { Badge } from '@/components/ui/card';

export const VerifiedBadge = () => <Badge tone="brand">Datos verificados</Badge>;

/** El distintivo nunca aparece solo en una página completa: esto dice qué significa (F4). */
export const VerifiedNote = () => (
  <p className="text-sm text-muted">
    Comprobamos la identidad y el contacto de este negocio. No certifica calidad ni garantía.
  </p>
);
