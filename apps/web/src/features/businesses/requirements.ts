import type { Business } from '@marketplace/contracts';

/** Lo que falta para enviar el negocio a verificación (documento 05, F3). */
export function missingRequirements(business: Business): string[] {
  const missing: string[] = [];
  if (!business.whatsappPhone) missing.push('El número de WhatsApp.');
  const hasPublicBranch = business.branches.some(
    (branch) => branch.status === 'ACTIVE' && branch.location.visibility === 'PUBLIC',
  );
  if (!hasPublicBranch && !business.coverage) {
    missing.push(
      'Una sucursal activa con ubicación pública o, si trabajas a domicilio, una zona de cobertura.',
    );
  }
  return missing;
}
