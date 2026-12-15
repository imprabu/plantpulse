package com.plantpulse.account.bundle;

import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * Soft capability catalog referenced by bundle {@code _meta.yml} ({@code capability:*} refs).
 * Bundles may only reference registered codes; unknown codes fail validation when enforced.
 */
@Component
public class CapabilityRegistry {

    public static final Set<String> DECODERS = Set.of("json-default", "modbus-float-le", "passthrough");
    public static final Set<String> WIDGETS = Set.of("latestValues", "deviceInventory", "timeSeries", "statusTiles");
    public static final Set<String> REPORTS = Set.of("aggregateSummary", "excursionLog");
    public static final Set<String> CONNECTORS = Set.of("CUSTOM_REST", "PCB_ODAMS");
    public static final Set<String> DATA_TYPES = Set.of("number", "string", "boolean", "enum");

    public boolean isDecoder(String code) {
        return code != null && DECODERS.contains(code);
    }

    public boolean isWidget(String code) {
        return code != null && WIDGETS.contains(code);
    }

    public boolean isReport(String code) {
        return code != null && REPORTS.contains(code);
    }

    public boolean isConnector(String code) {
        return code != null && CONNECTORS.contains(code);
    }

    public boolean isDataType(String code) {
        return code != null && DATA_TYPES.contains(code.toLowerCase());
    }
}
