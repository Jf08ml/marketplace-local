/** Textos para los códigos que lanzan las funciones de las migraciones 0006, 0008, 0021 y 0025. */
export const ORGANIZATION_ERRORS: Record<string, string> = {
  ACCOUNT_REQUIRED: 'Tu cuenta no puede realizar esta acción.',
  CITY_NOT_FOUND: 'Elige una ciudad de la lista.',
  // No revela quién registró el documento.
  DOCUMENT_ALREADY_REGISTERED:
    'No pudimos registrar la organización con ese documento. Escríbenos para revisarlo.',
  ORGANIZATION_NOT_FOUND: 'No encontramos la organización.',
  MEMBER_NOT_FOUND: 'No encontramos a esa persona en la organización.',
  ALREADY_MEMBER: 'Esa persona ya está en el equipo.',
  INVITATION_NOT_FOUND:
    'La invitación no es válida, ya venció o es para otro correo. Pide que te la envíen de nuevo.',
  PERMISSION_REQUIRED: 'No tienes permiso para realizar esta acción.',
  OWNER_REQUIRED: 'Solo un propietario puede hacer este cambio.',
  OWNER_ALREADY_JOINED: 'La organización ya tiene propietario. No hace falta invitarlo.',
  LEGAL_INFO_NOT_FOUND: 'La organización todavía no tiene datos legales.',
  REASON_REQUIRED: 'Escribe el motivo de la consulta.',
  PLATFORM_REQUIRED: 'Tu cuenta no administra la plataforma.',
  LAST_OWNER: 'La organización debe conservar al menos un propietario activo.',
};
