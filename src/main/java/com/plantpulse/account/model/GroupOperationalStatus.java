package com.plantpulse.account.model;

import com.plantpulse.account.exception.ApiException;

import java.util.Locale;

/** Day-to-day state of a group. Independent of the archive lifecycle ({@link GroupStatus}). */
public enum GroupOperationalStatus {
    ACTIVE,
    INACTIVE;

    /** Case-insensitive; throws {@code error.group.operational_status.invalid}. */
    public static GroupOperationalStatus parse(String value) {
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new ApiException("error.group.operational_status.invalid", String.valueOf(value));
        }
    }
}
