export const ORGANIZATION_ROLES = ['OWNER', 'ADMIN', 'EMPLOYEE'] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const PERMISSIONS = [
  'listings.edit',
  'listings.publish',
  'imports.run',
  'requests.view',
  'quotes.manage',
  'analytics.view',
  'business.manage',
  'members.manage',
  'org.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Matriz de docs/02-prd-mvp.md. Una prueba comprueba que la base de datos coincida. */
export const ROLE_PERMISSIONS: Record<OrganizationRole, readonly Permission[]> = {
  OWNER: PERMISSIONS,
  ADMIN: PERMISSIONS.filter((permission) => permission !== 'org.manage'),
  EMPLOYEE: ['listings.edit', 'requests.view', 'quotes.manage'],
};
