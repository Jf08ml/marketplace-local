import { ButtonLink } from '@/components/ui/button';

/** Ajena, suspendida o inexistente: el mismo mensaje, para no confirmar que existe (CA-05). */
export default function OrganizationNotFound() {
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-10">
      <h1 className="text-2xl font-bold">No encontramos la organización</h1>
      <p className="text-muted">Puede que ya no tengas acceso o que el enlace esté incompleto.</p>
      <ButtonLink href="/panel">Ver mis organizaciones</ButtonLink>
    </div>
  );
}
