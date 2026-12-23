import { apiRequest } from "./http";
import type {
  AccountInfo,
  BulkJob,
  BulkRequest,
  BulkSubmitResponse,
  CreateDeviceBody,
  DeviceCustomFieldDef,
  DeviceDto,
  DeviceIoMappingDto,
  DevicePageQuery,
  DiscoverSigninResponse,
  IntegrationDto,
  MemberDto,
  Page,
  PrivilegeDto,
  RoleDto,
  SessionResponse,
  SigninResponse,
  GroupDto,
  GroupOperationalStatus,
  GroupKind,
  GroupPageItem,
  GroupPageQuery,
  GroupStatusFilter,
  UpdateDeviceBody,
} from "./types";

export type ClientCtx = {
  token?: string | null;
  accountDomain?: string | undefined;
};

function ctxHeaders(ctx?: ClientCtx) {
  return { token: ctx?.token, accountDomain: ctx?.accountDomain };
}

export const plantpulse = {
  discoverSignin(emailAddress: string, password: string) {
    return apiRequest<DiscoverSigninResponse>("/accounts/signin/discover", {
      method: "POST",
      body: { emailAddress, password },
    });
  },

  signin(
    emailAddress: string,
    opts: {
      password?: string;
      continuationToken?: string;
      accountDomain: string;
    },
  ) {
    return apiRequest<SigninResponse>("/accounts/signin", {
      method: "POST",
      accountDomain: opts.accountDomain,
      body: {
        emailAddress,
        ...(opts.continuationToken
          ? { continuationToken: opts.continuationToken }
          : { password: opts.password }),
      },
    });
  },

  getSession(ctx?: ClientCtx) {
    return apiRequest<SessionResponse>("/accounts/session", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  getAccountInfo(ctx?: ClientCtx) {
    return apiRequest<AccountInfo>("/accounts/info", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  signup(body: Record<string, unknown>) {
    return apiRequest<{ message?: string; domain?: string }>(
      "/accounts/signup",
      {
        method: "POST",
        body,
      },
    );
  },

  validateActivationToken(token: string) {
    return apiRequest<unknown>(
      `/accounts/activate/validate-token?token=${encodeURIComponent(token)}`,
      {
        method: "GET",
      },
    );
  },

  activate(body: Record<string, unknown>) {
    return apiRequest<unknown>("/accounts/activate", { method: "POST", body });
  },

  listGroups(ctx?: ClientCtx, query?: { status?: GroupStatusFilter }) {
    const qs =
      query?.status && query.status !== "ACTIVE"
        ? `?status=${query.status}`
        : "";
    return apiRequest<GroupDto[]>(`/accounts/groups${qs}`, {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  listGroupsPage(query: GroupPageQuery, ctx?: ClientCtx) {
    const params = new URLSearchParams();
    params.set("page", String(query.page ?? 0));
    params.set("size", String(query.size ?? 20));
    if (query.q?.trim()) params.set("q", query.q.trim());
    if (query.status) params.set("status", query.status);
    if (query.operationalStatus)
      params.set("operationalStatus", query.operationalStatus);
    if (query.sort) params.set("sort", query.sort);
    return apiRequest<Page<GroupPageItem>>(
      `/accounts/groups/page?${params.toString()}`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  submitBulk(body: BulkRequest, ctx?: ClientCtx) {
    return apiRequest<BulkSubmitResponse>("/accounts/bulk-jobs", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  getBulkJob(id: number, ctx?: ClientCtx) {
    return apiRequest<BulkJob>(`/accounts/bulk-jobs/${id}`, {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  getGroup(idOrCode: string | number, ctx?: ClientCtx) {
    return apiRequest<GroupDto>(
      `/accounts/groups/${encodeURIComponent(String(idOrCode))}`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  archiveGroup(id: string | number, ctx?: ClientCtx) {
    return apiRequest<GroupDto>(`/accounts/groups/${id}/archive`, {
      method: "POST",
      ...ctxHeaders(ctx),
    });
  },

  /** Needs group.status; archived groups are rejected. */
  changeGroupStatus(
    id: string | number,
    status: GroupOperationalStatus,
    ctx?: ClientCtx,
  ) {
    return apiRequest<GroupDto>(`/accounts/groups/${id}/status`, {
      method: "POST",
      body: { status },
      ...ctxHeaders(ctx),
    });
  },

  restoreGroup(id: string | number, ctx?: ClientCtx) {
    return apiRequest<GroupDto>(`/accounts/groups/${id}/restore`, {
      method: "POST",
      ...ctxHeaders(ctx),
    });
  },

  createGroup(
    body: Partial<GroupDto> & { code: string; name: string },
    ctx?: ClientCtx,
  ) {
    return apiRequest<GroupDto>("/accounts/groups", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  updateGroup(id: string | number, body: Partial<GroupDto>, ctx?: ClientCtx) {
    return apiRequest<GroupDto>(`/accounts/groups/${id}`, {
      method: "PATCH",
      body,
      ...ctxHeaders(ctx),
    });
  },

  listGroupKinds(ctx?: ClientCtx) {
    return apiRequest<GroupKind[]>("/accounts/group-kinds", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  createGroupKind(body: { code: string; label: string }, ctx?: ClientCtx) {
    return apiRequest<GroupKind>("/accounts/group-kinds", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  listDevices(
    query?: {
      groupId?: string | number;
      groupCode?: string;
      deviceType?: string;
      includeArchived?: boolean;
    },
    ctx?: ClientCtx,
  ) {
    const params = new URLSearchParams();
    if (query?.groupId != null) params.set("groupId", String(query.groupId));
    if (query?.groupCode) params.set("groupCode", query.groupCode);
    if (query?.deviceType) params.set("deviceType", query.deviceType);
    if (query?.includeArchived) params.set("includeArchived", "true");
    const qs = params.toString();
    return apiRequest<DeviceDto[]>(`/accounts/devices${qs ? `?${qs}` : ""}`, {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  listDevicesPage(query: DevicePageQuery, ctx?: ClientCtx) {
    const params = new URLSearchParams();
    params.set("page", String(query.page ?? 0));
    params.set("size", String(query.size ?? 20));
    if (query.q?.trim()) params.set("q", query.q.trim());
    if (query.groupId != null) params.set("groupId", String(query.groupId));
    if (query.groupCode?.trim()) params.set("groupCode", query.groupCode.trim());
    if (query.deviceType?.trim())
      params.set("deviceType", query.deviceType.trim());
    if (query.status) params.set("status", query.status);
    if (query.sort) params.set("sort", query.sort);
    return apiRequest<Page<DeviceDto>>(
      `/accounts/devices/page?${params.toString()}`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  getDevice(idOrCode: string | number, ctx?: ClientCtx) {
    return apiRequest<DeviceDto>(
      `/accounts/devices/${encodeURIComponent(String(idOrCode))}`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  createDevice(
    groupId: string | number,
    body: CreateDeviceBody,
    ctx?: ClientCtx,
  ) {
    return apiRequest<DeviceDto>(`/accounts/groups/${groupId}/devices`, {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  updateDevice(
    deviceId: string | number,
    body: UpdateDeviceBody,
    ctx?: ClientCtx,
  ) {
    return apiRequest<DeviceDto>(`/accounts/devices/${deviceId}`, {
      method: "PATCH",
      body,
      ...ctxHeaders(ctx),
    });
  },

  archiveDevice(id: string | number, ctx?: ClientCtx) {
    return apiRequest<DeviceDto>(`/accounts/devices/${id}/archive`, {
      method: "POST",
      ...ctxHeaders(ctx),
    });
  },

  restoreDevice(id: string | number, ctx?: ClientCtx) {
    return apiRequest<DeviceDto>(`/accounts/devices/${id}/restore`, {
      method: "POST",
      ...ctxHeaders(ctx),
    });
  },

  listDeviceIoMappings(deviceIdOrCode: string | number, ctx?: ClientCtx) {
    return apiRequest<DeviceIoMappingDto[]>(
      `/accounts/devices/${encodeURIComponent(String(deviceIdOrCode))}/io-mappings`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  listDeviceTypeIoTemplates(deviceType: string, ctx?: ClientCtx) {
    return apiRequest<DeviceIoMappingDto[]>(
      `/accounts/device-types/${encodeURIComponent(deviceType)}/io-templates`,
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  replaceDeviceIoMappings(
    deviceId: string | number,
    mappings: DeviceIoMappingDto[],
    ctx?: ClientCtx,
  ) {
    return apiRequest<DeviceIoMappingDto[]>(
      `/accounts/devices/${deviceId}/io-mappings`,
      {
        method: "PUT",
        body: mappings,
        ...ctxHeaders(ctx),
      },
    );
  },

  listDeviceCustomFields(ctx?: ClientCtx) {
    return apiRequest<DeviceCustomFieldDef[]>(
      "/accounts/custom-fields?entityType=DEVICE",
      {
        method: "GET",
        ...ctxHeaders(ctx),
      },
    );
  },

  createDeviceCustomField(
    body: {
      key: string;
      label: string;
      dataType: "TEXT" | "NUMBER";
      required?: boolean;
    },
    ctx?: ClientCtx,
  ) {
    return apiRequest<DeviceCustomFieldDef>(
      "/accounts/custom-fields?entityType=DEVICE",
      {
        method: "POST",
        body,
        ...ctxHeaders(ctx),
      },
    );
  },

  updateDeviceCustomField(
    id: string,
    body: Record<string, unknown>,
    ctx?: ClientCtx,
  ) {
    return apiRequest<DeviceCustomFieldDef>(
      `/accounts/custom-fields/${id}`,
      {
        method: "PATCH",
        body,
        ...ctxHeaders(ctx),
      },
    );
  },

  deactivateDeviceCustomField(id: string, ctx?: ClientCtx) {
    return apiRequest<void>(`/accounts/custom-fields/${id}`, {
      method: "DELETE",
      ...ctxHeaders(ctx),
    });
  },

  listMembers(ctx?: ClientCtx) {
    return apiRequest<MemberDto[]>("/accounts/members", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  inviteMember(body: Record<string, unknown>, ctx?: ClientCtx) {
    return apiRequest<MemberDto>("/accounts/members/invite", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  updateMember(
    userId: number | string,
    body: Record<string, unknown>,
    ctx?: ClientCtx,
  ) {
    return apiRequest<MemberDto>(`/accounts/members/${userId}`, {
      method: "PATCH",
      body,
      ...ctxHeaders(ctx),
    });
  },

  removeMember(userId: number | string, ctx?: ClientCtx) {
    return apiRequest<void>(`/accounts/members/${userId}`, {
      method: "DELETE",
      ...ctxHeaders(ctx),
    });
  },

  listRoles(ctx?: ClientCtx) {
    return apiRequest<RoleDto[]>("/accounts/roles", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  getRole(roleId: number | string, ctx?: ClientCtx) {
    return apiRequest<RoleDto>(`/accounts/roles/${roleId}`, {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  listPrivileges(ctx?: ClientCtx) {
    return apiRequest<PrivilegeDto[]>("/accounts/privileges", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  createRole(
    body: {
      code: string;
      name: string;
      description?: string;
      privilegeCodes?: string[];
    },
    ctx?: ClientCtx,
  ) {
    return apiRequest<RoleDto>("/accounts/roles", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  updateRole(
    roleId: number | string,
    body: Record<string, unknown>,
    ctx?: ClientCtx,
  ) {
    return apiRequest<RoleDto>(`/accounts/roles/${roleId}`, {
      method: "PATCH",
      body,
      ...ctxHeaders(ctx),
    });
  },

  setRolePrivileges(
    roleId: number | string,
    privilegeCodes: string[],
    ctx?: ClientCtx,
  ) {
    return apiRequest<RoleDto>(`/accounts/roles/${roleId}/privileges`, {
      method: "PUT",
      body: { privilegeCodes },
      ...ctxHeaders(ctx),
    });
  },

  deactivateRole(roleId: number | string, ctx?: ClientCtx) {
    return apiRequest<void>(`/accounts/roles/${roleId}`, {
      method: "DELETE",
      ...ctxHeaders(ctx),
    });
  },

  listIntegrations(ctx?: ClientCtx) {
    return apiRequest<IntegrationDto[]>("/accounts/integrations", {
      method: "GET",
      ...ctxHeaders(ctx),
    });
  },

  createIntegration(body: Record<string, unknown>, ctx?: ClientCtx) {
    return apiRequest<IntegrationDto>("/accounts/integrations", {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  haltIntegration(id: string, body: { reason?: string }, ctx?: ClientCtx) {
    return apiRequest<IntegrationDto>(`/accounts/integrations/${id}/halt`, {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },

  resumeIntegration(
    id: string,
    body: Record<string, unknown> = {},
    ctx?: ClientCtx,
  ) {
    return apiRequest<IntegrationDto>(`/accounts/integrations/${id}/resume`, {
      method: "POST",
      body,
      ...ctxHeaders(ctx),
    });
  },
};
