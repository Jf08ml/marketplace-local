export const USER_STATUSES = ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DELETED'] as const;
export const ORGANIZATION_TYPES = ['COMPANY', 'INDIVIDUAL'] as const;
export const ORGANIZATION_STATUSES = ['ACTIVE', 'SUSPENDED', 'CLOSED'] as const;
export const MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED', 'REVOKED'] as const;
export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'] as const;
export const JOB_STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'DEAD', 'CANCELLED'] as const;
export const CATEGORY_VERTICALS = ['HARDWARE', 'HOME_SERVICES', 'TECH_REPAIR', 'FUTURE'] as const;
export const LISTING_TYPES = ['PRODUCT', 'SERVICE'] as const;
export const LISTING_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'PAUSED',
  'REJECTED',
  'SUSPENDED',
  'ARCHIVED',
] as const;
export const BUSINESS_STATUSES = [
  'DRAFT',
  'PENDING_VERIFICATION',
  'ACTIVE',
  'REJECTED',
  'SUSPENDED',
  'ARCHIVED',
] as const;
export const VERIFICATION_STATUSES = [
  'SUBMITTED',
  'IN_REVIEW',
  'NEEDS_INFO',
  'APPROVED',
  'REJECTED',
] as const;
export const VERIFICATION_METHODS = [
  'VISIT',
  'CALL',
  'PUBLIC_REGISTRY',
  'DOCUMENT_REVIEW',
] as const;
/** Comprobaciones posibles al verificar. */
export const VERIFICATION_CHECKS = ['IDENTITY', 'CONTACT', 'LOCATION', 'ACTIVITY'] as const;
export const BRANCH_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export const LOCATION_VISIBILITIES = ['PUBLIC', 'APPROXIMATE', 'HIDDEN'] as const;
export const COVERAGE_AREA_TYPES = ['CITY', 'NEIGHBORHOOD', 'RADIUS'] as const;
export const MEDIA_PURPOSES = [
  'BUSINESS_LOGO',
  'LISTING_IMAGE',
  'REQUEST_ATTACHMENT',
  'IMPORT_FILE',
] as const;
export const MEDIA_STATUSES = ['PENDING_UPLOAD', 'PROCESSING', 'READY', 'REJECTED'] as const;
export const MEDIA_VISIBILITIES = ['PUBLIC', 'PRIVATE'] as const;
