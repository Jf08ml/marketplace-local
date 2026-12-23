import { ButtonLink } from '@/components/ui/button';

export default function AdminNotFound() {
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-10">
      <h1 className="text-2xl font-bold">No encontramos la página</h1>
      <p className="text-muted">Puede que ya no exista o que tu cuenta no tenga acceso.</p>
      <ButtonLink href="/cuenta">Ir a mi cuenta</ButtonLink>
    </div>
  );
}
