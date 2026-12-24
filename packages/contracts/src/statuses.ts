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
export const IMPORT_FORMATS = ['CSV', 'XLSX'] as const;
export const IMPORT_STATUSES = [
  'UPLOADED',
  'VALIDATING',
  'READY',
  'IMPORTING',
  'COMPLETED',
  'COMPLETED_WITH_ERRORS',
  'FAILED',
  'CANCELLED',
] as const;
export const IMPORT_ROW_STATUSES = [
  'PENDING',
  'VALID',
  'INVALID',
  'IMPORTED',
  'FAILED',
  'SKIPPED',
] as const;
export const IMPORT_OPERATIONS = ['CREATE', 'UPDATE'] as const;
/** Qué hacer con lo que parece repetido y no se puede identificar por código. */
export const IMPORT_POLICIES = ['SKIP_DUPLICATES', 'CREATE_ALL'] as const;
export const IMPORT_SKIP_REASONS = ['POSSIBLE_DUPLICATE', 'ARCHIVED_LISTING'] as const;
export const REPORT_TARGETS = ['LISTING', 'BUSINESS'] as const;
export const REPORT_REASONS = [
  'FALSE_INFO',
  'FRAUD',
  'PROHIBITED',
  'OFFENSIVE',
  'DUPLICATE',
  'OTHER',
] as const;
export const REPORT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export const MODERATION_TARGETS = ['LISTING', 'BUSINESS', 'ORGANIZATION'] as const;
export const MODERATION_ACTIONS = [
  'APPROVE',
  'REJECT',
  'REQUEST_INFO',
  'SUSPEND',
  'RESTORE',
] as const;
