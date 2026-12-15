export type DiscoverAccount = {
  accountId: number;
  companyName: string;
  accountDomain: string;
  roleCode: string;
};

export type DiscoverSigninResponse = {
  emailAddress: string;
  continuationToken: string;
  accounts: DiscoverAccount[];
};

export type SigninResponse = {
  jwtToken: string;
  sessionId: string;
};

export type GroupScopeDto = {
  mode?: "ALL_GROUPS" | "SELECTED" | string;
  groupIds?: number[];
  groupCodes?: string[];
};

export type SessionResponse = {
  sessionId?: string;
  accountId?: number;
  userId?: number;
  roleId?: number;
  roleCode?: string;
  roleName?: string;
  emailAddress?: string;
  firstName?: string;
  lastName?: string;
  accountDomain?: string;
  companyName?: string;
  domain?: string;
  token?: string;
  privileges?: string[];
  groupScope?: GroupScopeDto;
  /** Vertical bundle code (e.g. PLANT_MONITORING). */
  bundleType?: string;
  bundleVersion?: number;
};

export type AccountInfo = {
  id?: number;
  domain?: string;
  plan?: string;
  status?: string;
  industryType?: string;
  companyName?: string;
  currentUserId?: number;
  currentUserRole?: string;
  organizationId?: number;
  organizationName?: string;
  productCode?: string;
  productName?: string;
};

export type GroupKind = {
  code: string;
  label: string;
  source: "INDUSTRY" | "ACCOUNT";
};

export type GroupDto = {
  id: number | string;
  code: string;
  name: string;
  timezone?: string;
  /** Archive lifecycle: ACTIVE or ARCHIVED. */
  status?: string;
  /** Operational state, separate from archiving; kept while archived. */
  operationalStatus?: GroupOperationalStatus;
  kind?: string;
  address?: string | null | undefined;
  description?: string | null | undefined;
  /** Epoch seconds from the API (OffsetDateTime default serialization). */
  createdAt?: number | string | null;
  updatedAt?: number | string | null;
  /** Set while ARCHIVED; the group is hard-deleted at purgeAt. */
  archivedAt?: number | string | null;
  purgeAt?: number | string | null;
  /** Devices that were archived together with the group (restored with it). */
  archivedDeviceCount?: number | null;
  /** Devices archived or restored by the last archive/restore call. */
  affectedDeviceCount?: number | null;
};

export type GroupStatusFilter = "ACTIVE" | "ARCHIVED" | "ALL";

export const GROUP_OPERATIONAL_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type GroupOperationalStatus = (typeof GROUP_OPERATIONAL_STATUSES)[number];

/** Group row from the paged list; carries the active device count. */
export type GroupPageItem = GroupDto & { deviceCount?: number | null};

export type Page<T> = {
  items: T[];
  /** Zero-based. */
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type GroupPageQuery = {
  page?: number;
  size?: number;
  q?: string;
  status?: GroupStatusFilter;
  operationalStatus?: GroupOperationalStatus | undefined;
  sort?: string;
};

/** Entity types with a registered backend bulk handler. */
export type BulkEntityType = "GROUP" | "DEVICE";

export type BulkRequest = {
  entityType: BulkEntityType;
  action: string;
  ids: number[];
  payload?: Record<string, unknown>;
};

export type BulkItemStatus = "SUCCEEDED" | "FAILED" | "SKIPPED";

export type BulkItemResult = {
  id: number;
  label?: string | null;
  status: BulkItemStatus;
  error?: string | null;
  details?: Record<string, unknown> | null;
};

export type BulkSubmitResponse =
  | { mode: "SYNC"; results: BulkItemResult[] }
  | { mode: "ASYNC"; jobId: number };

export type BulkJobStatus =
  "QUEUED" | "RUNNING" | "SUCCEEDED" | "PARTIAL" | "FAILED";

export type BulkJob = {
  id: number;
  entityType: BulkEntityType;
  action: string;
  status: BulkJobStatus;
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  results?: BulkItemResult[] | null;
  createdAt?: number | string | null;
  startedAt?: number | string | null;
  finishedAt?: number | string | null;
};

export type DeviceStatusFilter = "ACTIVE" | "ARCHIVED";

export type DevicePageQuery = {
  page?: number | undefined;
  size?: number | undefined;
  q?: string | undefined;
  groupId?: string | number | undefined;
  groupCode?: string | undefined;
  deviceType?: string | undefined;
  status?: DeviceStatusFilter | undefined;
  sort?: string | undefined;
};

export type DeviceDto = {
  id: string | number;
  accountId: number;
  groupId: string | number;
  groupCode: string;
  deviceCode: string;
  deviceType: string;
  model?: string | null;
  serial?: string | null;
  parentDeviceId?: string | number | null;
  status?: string;
  customFields?: Record<string, string | number | null>;
  archivedAt?: number | string | null;
  archivedWithGroup?: boolean | null;
  createdAt?: number | string | null;
  updatedAt?: number | string | null;
  /** Set on restore when the parent group was also restored. */
  parentGroupRestored?: boolean | null;
  /** Devices restored with the parent group (when parentGroupRestored). */
  affectedDeviceCount?: number | null;
};

export type CreateDeviceBody = {
  deviceCode: string;
  deviceType: string;
  model?: string;
  serial?: string;
  parentDeviceId?: number | null;
  customFields?: Record<string, string | number | null>;
};

export type UpdateDeviceBody = {
  model?: string | null;
  serial?: string | null;
  parentDeviceId?: number | null;
  status?: string;
  customFields?: Record<string, string | number | null>;
};

export type DeviceIoMappingDto = {
  id?: number | string;
  deviceMetricParameter: string;
  internalKey: string;
  ingestColumn: string;
  unit?: string | null;
  dataType?: string | null;
  sortOrder?: number | null;
  enabled?: boolean | null;
};

export type DeviceCustomFieldDef = {
  id: string;
  key: string;
  label: string;
  dataType: "TEXT" | "NUMBER";
  sortOrder: number;
  required: boolean;
  active: boolean;
};

export type MemberDto = {
  userId: number;
  emailAddress: string;
  firstName?: string;
  lastName?: string;
  roleId?: number;
  roleCode?: string;
  roleName?: string;
  status?: string;
  lastActiveAt?: string | null;
  invitedAt?: string | null;
  groupScope?: GroupScopeDto;
};

export type RoleDto = {
  id: number;
  code: string;
  name: string;
  description?: string;
  roleType?: "SYSTEM" | "CUSTOM" | string;
  isCustom?: boolean;
  hierarchyLevel?: number;
  privileges?: string[];
};

export type PrivilegeDto = {
  id: number;
  code: string;
  name: string;
  description?: string;
  category?: string;
};

export type IntegrationDto = {
  id: string;
  accountId: number;
  name: string;
  type: string;
  pushStatus?: string;
  lifecycle?: string;
  pushMode?: string;
  config?: Record<string, unknown>;
};
