/**
 * Flip-point for Site→Group rename in Vitest.
 * Phase 4 = group vocabulary.
 */
export const names = {
  groupsPath: "groups",
  groupsRoute: "/groups",
  groupIdField: "groupId",
  groupCodeField: "groupCode",
  groupScopeField: "groupScope",
  groupCodesField: "groupCodes",
  customFieldsPath: "custom-fields",
  privPrefix: "group",
  errArchived: "error.group.archived",
  errNotFound: "error.group.notfound",
  scopeAll: "ALL_GROUPS",
  bulkEntity: "GROUP",
} as const;

export type Names = typeof names;
