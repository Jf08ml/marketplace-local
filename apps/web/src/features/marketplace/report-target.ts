/** Qué se reporta, en la dirección: `/reportar?publicacion=…` o `/reportar?negocio=…`. */
const PARAMS = { LISTING: 'publicacion', BUSINESS: 'negocio' } as const;
type Target = keyof typeof PARAMS;

const PATH = /^\/reportar\?(?:publicacion|negocio)=[a-z0-9-]{1,200}$/;

export const reportPath = (type: Target, slug: string) => `/reportar?${PARAMS[type]}=${slug}`;

/** Ingresar y volver al reporte. */
export const loginToReport = (path: string) => `/ingresar?volver=${encodeURIComponent(path)}`;

/** A dónde volver después de ingresar. Solo el reporte: nunca otro sitio (redirección abierta). */
export const readReturn = (value: string | string[] | undefined) =>
  typeof value === 'string' && PATH.test(value) ? value : null;
