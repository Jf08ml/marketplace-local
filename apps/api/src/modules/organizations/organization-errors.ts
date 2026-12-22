/** Textos para los códigos que lanzan las funciones de la migración 0006. */
export const ORGANIZATION_ERRORS: Record<string, string> = {
  ACCOUNT_REQUIRED: 'Tu cuenta no puede realizar esta acción.',
  // No revela quién registró el documento.
  DOCUMENT_ALREADY_REGISTERED:
    'No pudimos registrar la organización con ese documento. Escríbenos para revisarlo.',
  ORGANIZATION_NOT_FOUND: 'No encontramos la organización.',
  MEMBER_NOT_FOUND: 'No encontramos a esa persona en la organización.',
  PERMISSION_REQUIRED: 'No tienes permiso para realizar esta acción.',
  OWNER_REQUIRED: 'Solo un propietario puede hacer este cambio.',
  LAST_OWNER: 'La organización debe conservar al menos un propietario activo.',
};
