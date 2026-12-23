export const USER_STATUSES = ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DELETED'] as const;
export const ORGANIZATION_TYPES = ['COMPANY', 'INDIVIDUAL'] as const;
export const ORGANIZATION_STATUSES = ['ACTIVE', 'SUSPENDED', 'CLOSED'] as const;
export const MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED', 'REVOKED'] as const;
export const JOB_STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'DEAD', 'CANCELLED'] as const;
export const CATEGORY_VERTICALS = ['HARDWARE', 'HOME_SERVICES', 'TECH_REPAIR', 'FUTURE'] as const;
export const LISTING_TYPES = ['PRODUCT', 'SERVICE'] as const;
export const BUSINESS_STATUSES = [
  'DRAFT',
  'PENDING_VERIFICATION',
  'ACTIVE',
  'REJECTED',
  'SUSPENDED',
  'ARCHIVED',
] as const;
export const BRANCH_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export const LOCATION_VISIBILITIES = ['PUBLIC', 'APPROXIMATE', 'HIDDEN'] as const;
export const COVERAGE_AREA_TYPES = ['CITY', 'NEIGHBORHOOD', 'RADIUS'] as const;
