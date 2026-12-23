import { ButtonLink } from '@/components/ui/button';

/** Ajeno o inexistente: el mismo mensaje, para no confirmar que existe (CA-05). */
export default function BusinessNotFound() {
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-10">
      <h1 className="text-2xl font-bold">No encontramos lo que buscas</h1>
      <p className="text-muted">Puede que ya no tengas acceso o que el enlace esté incompleto.</p>
      <ButtonLink href="/panel">Volver al panel</ButtonLink>
    </div>
  );
}
