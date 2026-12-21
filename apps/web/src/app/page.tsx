import { ButtonLink } from '@/components/ui/button';
import { sketchesHidden } from '@/features/sketches/visibility';

// El enlace a los bocetos depende de HIDE_SKETCHES en ejecución, no al compilar.
export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-14">
      <h1 className="text-3xl font-bold text-balance sm:text-4xl">
        Encuentra productos y servicios de negocios de Neiva
      </h1>
      <p className="text-lg text-muted">
        Sitio en construcción. Mientras tanto puedes crear tu cuenta.
      </p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/registro" size="lg">
          Crear cuenta
        </ButtonLink>
        {!sketchesHidden() && (
          <ButtonLink href="/bocetos" size="lg" variant="secondary">
            Ver bocetos
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
