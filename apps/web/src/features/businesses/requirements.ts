import type { Business } from '@marketplace/contracts';

/** Lo que falta para enviar el negocio a verificación (documento 05, F3). */
export function missingRequirements(business: Business): string[] {
  const missing: string[] = [];
  if (!business.whatsappPhone) missing.push('El número de WhatsApp.');
  const hasPublicBranch = business.branches.some(
    (branch) => branch.status === 'ACTIVE' && branch.location.visibility === 'PUBLIC',
  );
  if (!hasPublicBranch) {
    // Las zonas de cobertura llegan con S2-04.
    missing.push(
      'Una sucursal activa con ubicación pública. Si trabajas a domicilio, una zona de cobertura: todavía no se puede crear.',
    );
  }
  return missing;
}
