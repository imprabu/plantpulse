package com.plantpulse.account.model;

/**
 * Known pilot device types. Stored as varchar for extensibility.
 */
public final class DeviceType {
    public static final String HORIBA_STP = "HORIBA_STP";
    public static final String HORIBA_WTP = "HORIBA_WTP";
    public static final String GATEWAY = "GATEWAY";

    private DeviceType() {
    }
}
