package com.plantpulse.account.support;

/**
 * Single flip-point for the Site→Group rename. Phase 2 uses group vocabulary
 * (paths, JSON fields, privileges, errors). Contract tests stay green via these constants.
 */
public final class Names {

    private Names() {}

    /** Path segment under /accounts and /channel/accounts */
    public static final String GROUPS_PATH = "groups";
    public static final String GROUP_KINDS_PATH = "group-kinds";
    public static final String CUSTOM_FIELDS_PATH = "custom-fields";

    public static final String GROUP_ID_FIELD = "groupId";
    public static final String GROUP_CODE_FIELD = "groupCode";
    public static final String GROUP_SCOPE_FIELD = "groupScope";
    public static final String GROUP_CODES_FIELD = "groupCodes";
    public static final String ARCHIVED_WITH_GROUP_FIELD = "archivedWithGroup";

    public static final String PRIV_PREFIX = "group";
    public static final String PRIV_VIEW = "group.view";
    public static final String PRIV_CREATE = "group.create";
    public static final String PRIV_UPDATE = "group.update";
    public static final String PRIV_STATUS = "group.status";
    public static final String PRIV_ARCHIVE = "group.archive";

    public static final String ERR_PREFIX = "error.group";
    public static final String ERR_NOTFOUND = "error.group.notfound";
    public static final String ERR_ARCHIVED = "error.group.archived";
    public static final String ERR_DUPLICATE = "error.group.duplicate";
    public static final String ERR_SORT_INVALID = "error.group.sort.invalid";
    public static final String ERR_TIMEZONE_INVALID = "error.group.timezone.invalid";
    public static final String ERR_KIND_NOTFOUND = "error.group.kind.notfound";
    public static final String ERR_OPERATIONAL_STATUS_INVALID = "error.group.operational_status.invalid";

    public static final String SCOPE_ALL = "ALL_GROUPS";
    public static final String SCOPE_SELECTED = "SELECTED";

    public static final String BULK_ENTITY = "GROUP";

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_ARCHIVED = "ARCHIVED";

    public static String accountsGroups() {
        return "/accounts/" + GROUPS_PATH;
    }

    public static String accountsGroup(String idOrCode) {
        return accountsGroups() + "/" + idOrCode;
    }

    public static String accountsGroupDevices(long groupId) {
        return accountsGroup(String.valueOf(groupId)) + "/devices";
    }

    public static String channelGroups() {
        return "/channel/accounts/" + GROUPS_PATH;
    }

    public static String channelGroup(String code) {
        return channelGroups() + "/" + code;
    }

    public static String accountsGroupKinds() {
        return "/accounts/" + GROUP_KINDS_PATH;
    }

    public static String accountsCustomFields() {
        return "/accounts/" + CUSTOM_FIELDS_PATH;
    }
}
