package com.plantpulse.account.bundle;

import org.springframework.core.io.ClassPathResource;
import org.yaml.snakeyaml.Yaml;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Validates merged bundle documents against {@code bundles/_meta.yml} (required keys,
 * itemDefaults fill, metric/deviceType refs). Capability registries are soft-checked.
 */
public final class BundleValidator {

    private static final Pattern CODE = Pattern.compile("^[A-Z][A-Z0-9_]{2,63}$");
    private static final Pattern METRIC_KEY = Pattern.compile("^[a-z][a-z0-9_]*$");

    private final Map<String, Object> meta;
    private final Map<String, Object> itemDefaults;

    public BundleValidator(Map<String, Object> meta, Map<String, Object> base) {
        this.meta = meta == null ? Map.of() : meta;
        @SuppressWarnings("unchecked")
        Map<String, Object> defaults = base == null
                ? Map.of()
                : (Map<String, Object>) base.getOrDefault("itemDefaults", Map.of());
        this.itemDefaults = defaults;
    }

    public static BundleValidator fromClasspath() {
        Yaml yaml = new Yaml();
        try (InputStream metaIn = new ClassPathResource("bundles/_meta.yml").getInputStream();
             InputStream baseIn = new ClassPathResource("bundles/_base.yml").getInputStream()) {
            @SuppressWarnings("unchecked")
            Map<String, Object> meta = yaml.load(metaIn);
            @SuppressWarnings("unchecked")
            Map<String, Object> base = yaml.load(baseIn);
            return new BundleValidator(meta, base);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to load bundle meta/base for validation", e);
        }
    }

    /** Apply itemDefaults then validate; returns the filled document. */
    @SuppressWarnings("unchecked")
    public Map<String, Object> applyDefaultsAndValidate(Map<String, Object> merged) {
        Map<String, Object> doc = deepCopy(merged);
        applyListDefaults(doc, "groupKinds", "groupKinds");
        applyListDefaults(doc, "metrics", "metrics");
        applyListDefaults(doc, "deviceTypes", "deviceTypes");
        applyListDefaults(doc, "reports", "reports");
        applyCustomFieldDefaults(doc);
        applyWidgetDefaults(doc);
        List<String> errors = new ArrayList<>();
        validateTopLevel(doc, errors);
        validateMetrics(doc, errors);
        validateDeviceTypes(doc, errors);
        validateDashboard(doc, errors);
        validateMeasurements(doc, errors);
        if (!errors.isEmpty()) {
            throw new IllegalArgumentException("Bundle validation failed for "
                    + doc.get("code") + ": " + String.join("; ", errors));
        }
        return doc;
    }

    @SuppressWarnings("unchecked")
    private void applyListDefaults(Map<String, Object> doc, String listKey, String defaultsKey) {
        Object listObj = doc.get(listKey);
        if (!(listObj instanceof List<?> list)) {
            return;
        }
        Map<String, Object> defaults = (Map<String, Object>) itemDefaults.getOrDefault(defaultsKey, Map.of());
        if (defaults.isEmpty()) {
            return;
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> m)) {
                continue;
            }
            Map<String, Object> copy = new LinkedHashMap<>(defaults);
            copy.putAll((Map<String, Object>) m);
            out.add(copy);
        }
        doc.put(listKey, out);
    }

    @SuppressWarnings("unchecked")
    private void applyCustomFieldDefaults(Map<String, Object> doc) {
        Object cf = doc.get("customFields");
        if (!(cf instanceof Map<?, ?> cfMap)) {
            return;
        }
        Map<String, Object> defaults = (Map<String, Object>) itemDefaults.getOrDefault("customFields", Map.of());
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<?, ?> e : cfMap.entrySet()) {
            if (!(e.getValue() instanceof List<?> list)) {
                out.put(String.valueOf(e.getKey()), e.getValue());
                continue;
            }
            List<Map<String, Object>> filled = new ArrayList<>();
            for (Object item : list) {
                if (!(item instanceof Map<?, ?> m)) {
                    continue;
                }
                Map<String, Object> copy = new LinkedHashMap<>(defaults);
                copy.putAll((Map<String, Object>) m);
                // Accept YAML "type" as alias for dataType
                if (!copy.containsKey("dataType") && copy.containsKey("type")) {
                    copy.put("dataType", String.valueOf(copy.get("type")).toLowerCase());
                }
                filled.add(copy);
            }
            out.put(String.valueOf(e.getKey()), filled);
        }
        doc.put("customFields", out);
    }

    @SuppressWarnings("unchecked")
    private void applyWidgetDefaults(Map<String, Object> doc) {
        Object dash = doc.get("dashboard");
        if (!(dash instanceof Map<?, ?> dashMap)) {
            return;
        }
        Object widgets = dashMap.get("widgets");
        if (!(widgets instanceof List<?> list)) {
            return;
        }
        Map<String, Object> defaults = (Map<String, Object>) itemDefaults.getOrDefault("dashboard.widgets", Map.of());
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> m)) {
                continue;
            }
            Map<String, Object> copy = new LinkedHashMap<>(defaults);
            copy.putAll((Map<String, Object>) m);
            out.add(copy);
        }
        Map<String, Object> newDash = new LinkedHashMap<>((Map<String, Object>) dashMap);
        newDash.put("widgets", out);
        doc.put("dashboard", newDash);
    }

    private void validateTopLevel(Map<String, Object> doc, List<String> errors) {
        requireString(doc, "code", errors);
        requireString(doc, "name", errors);
        requireString(doc, "description", errors);
        requireString(doc, "extends", errors);
        if (doc.get("version") == null) {
            errors.add("version is required");
        }
        if (doc.get("enabled") == null) {
            errors.add("enabled is required");
        }
        String code = String.valueOf(doc.getOrDefault("code", ""));
        if (!code.isBlank() && !CODE.matcher(code).matches()) {
            errors.add("code must match " + CODE.pattern());
        }
        Object terminology = doc.get("terminology");
        if (!(terminology instanceof Map<?, ?> termMap) || !termMap.containsKey("en")) {
            errors.add("terminology.en is required");
        }
        Object kinds = doc.get("groupKinds");
        if (!(kinds instanceof List<?> kl) || kl.isEmpty()) {
            errors.add("groupKinds must be a non-empty list");
        }
    }

    @SuppressWarnings("unchecked")
    private void validateMetrics(Map<String, Object> doc, List<String> errors) {
        Object metrics = doc.get("metrics");
        if (!(metrics instanceof List<?> list) || list.isEmpty()) {
            errors.add("metrics must be a non-empty list");
            return;
        }
        Set<String> keys = new HashSet<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> m)) {
                errors.add("metrics items must be maps");
                continue;
            }
            String key = String.valueOf(m.get("key") == null ? "" : m.get("key"));
            if (key.isBlank() || !METRIC_KEY.matcher(key).matches()) {
                errors.add("invalid metric key: " + key);
            }
            if (!keys.add(key)) {
                errors.add("duplicate metric key: " + key);
            }
            if (m.get("label") == null) {
                errors.add("metric " + key + " missing label");
            }
            if (m.get("unit") == null) {
                errors.add("metric " + key + " missing unit");
            }
            Object dataType = m.get("dataType");
            if (dataType != null && !"number".equals(String.valueOf(dataType))) {
                errors.add("metric " + key + " dataType must be number (got " + dataType + ")");
            }
        }
        doc.put("_metricKeys", keys);
    }

    @SuppressWarnings("unchecked")
    private void validateDeviceTypes(Map<String, Object> doc, List<String> errors) {
        Object deviceTypes = doc.get("deviceTypes");
        if (!(deviceTypes instanceof List<?> list) || list.isEmpty()) {
            errors.add("deviceTypes must be a non-empty list");
            return;
        }
        @SuppressWarnings("unchecked")
        Set<String> metricKeys = (Set<String>) doc.getOrDefault("_metricKeys", Set.of());
        Set<String> codes = new HashSet<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> m)) {
                continue;
            }
            String code = String.valueOf(m.get("code") == null ? "" : m.get("code"));
            if (code.isBlank()) {
                errors.add("deviceType missing code");
                continue;
            }
            if (!codes.add(code)) {
                errors.add("duplicate deviceType code: " + code);
            }
            Object io = m.get("io");
            if (!(io instanceof List<?> ioList)) {
                continue;
            }
            for (Object ioItem : ioList) {
                if (!(ioItem instanceof Map<?, ?> ioMap)) {
                    continue;
                }
                String metric = String.valueOf(ioMap.get("metric") == null ? "" : ioMap.get("metric"));
                if (!metric.isBlank() && !metricKeys.isEmpty() && !metricKeys.contains(metric)) {
                    errors.add("deviceType " + code + " io metric '" + metric + "' not in metrics");
                }
                if (ioMap.get("parameter") == null || ioMap.get("ingestColumn") == null) {
                    errors.add("deviceType " + code + " io requires parameter and ingestColumn");
                }
            }
        }
    }

    @SuppressWarnings("unchecked")
    private void validateDashboard(Map<String, Object> doc, List<String> errors) {
        Object dash = doc.get("dashboard");
        if (!(dash instanceof Map<?, ?> dashMap)) {
            return;
        }
        Object widgets = dashMap.get("widgets");
        if (!(widgets instanceof List<?> list) || list.isEmpty()) {
            errors.add("dashboard.widgets must be non-empty when dashboard is present");
            return;
        }
        @SuppressWarnings("unchecked")
        Set<String> metricKeys = (Set<String>) doc.getOrDefault("_metricKeys", Set.of());
        for (Object w : list) {
            if (!(w instanceof Map<?, ?> wm)) {
                continue;
            }
            Object metrics = wm.get("metrics");
            if (metrics instanceof List<?> ml) {
                for (Object mk : ml) {
                    String key = String.valueOf(mk);
                    if (!metricKeys.isEmpty() && !metricKeys.contains(key)) {
                        errors.add("widget " + wm.get("id") + " references unknown metric " + key);
                    }
                }
            }
        }
    }

    @SuppressWarnings("unchecked")
    private void validateMeasurements(Map<String, Object> doc, List<String> errors) {
        Object measurements = doc.get("measurements");
        if (!(measurements instanceof Map<?, ?> mm)) {
            return;
        }
        Object defaults = mm.get("defaultMetrics");
        if (!(defaults instanceof List<?> list) || list.isEmpty()) {
            errors.add("measurements.defaultMetrics must be non-empty when measurements is present");
            return;
        }
        @SuppressWarnings("unchecked")
        Set<String> metricKeys = (Set<String>) doc.getOrDefault("_metricKeys", Set.of());
        for (Object mk : list) {
            String key = String.valueOf(mk);
            if (!metricKeys.isEmpty() && !metricKeys.contains(key)) {
                errors.add("measurements.defaultMetrics unknown metric " + key);
            }
        }
    }

    private static void requireString(Map<String, Object> doc, String key, List<String> errors) {
        Object v = doc.get(key);
        if (v == null || String.valueOf(v).isBlank()) {
            errors.add(key + " is required");
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> deepCopy(Map<String, Object> src) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : src.entrySet()) {
            Object v = e.getValue();
            if (v instanceof Map<?, ?> m) {
                out.put(e.getKey(), deepCopy((Map<String, Object>) m));
            } else if (v instanceof List<?> list) {
                List<Object> copy = new ArrayList<>();
                for (Object item : list) {
                    if (item instanceof Map<?, ?> im) {
                        copy.add(deepCopy((Map<String, Object>) im));
                    } else {
                        copy.add(item);
                    }
                }
                out.put(e.getKey(), copy);
            } else {
                out.put(e.getKey(), v);
            }
        }
        return out;
    }
}
