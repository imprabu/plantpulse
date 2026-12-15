package com.plantpulse.account.bundle;

import java.util.Map;

/**
 * Renders bundle terminology placeholders such as {@code {group}}, {@code {groups.lower}}.
 */
public final class TermRenderer {

    private TermRenderer() {}

    @SuppressWarnings("unchecked")
    public static String render(BundleDefinition bundle, String template) {
        if (template == null) {
            return null;
        }
        Map<String, Object> terminology = bundle.terminology();
        Object en = terminology.get("en");
        if (!(en instanceof Map<?, ?> enMap)) {
            return template;
        }
        String out = template;
        out = replaceTerm(out, enMap, "group", "group", "groups");
        out = replaceTerm(out, enMap, "device", "device", "devices");
        out = replaceTerm(out, enMap, "metric", "metric", "metrics");
        out = replaceTerm(out, enMap, "groupKind", "groupKind", "groupKinds");
        out = replaceTerm(out, enMap, "deviceType", "deviceType", "deviceTypes");
        out = replaceTerm(out, enMap, "member", "member", "members");
        out = replaceTerm(out, enMap, "integration", "integration", "integrations");
        out = replaceTerm(out, enMap, "report", "report", "reports");
        Object title = enMap.get("dashboardTitle");
        if (title != null) {
            out = out.replace("{dashboardTitle}", String.valueOf(title));
        }
        Object tagline = enMap.get("appTagline");
        if (tagline != null) {
            out = out.replace("{appTagline}", String.valueOf(tagline));
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static String replaceTerm(String template, Map<?, ?> enMap, String key,
                                      String singularPlaceholder, String pluralPlaceholder) {
        Object term = enMap.get(key);
        String singular;
        String plural;
        if (term instanceof Map<?, ?> tm) {
            singular = String.valueOf(tm.get("singular") == null ? key : tm.get("singular"));
            plural = String.valueOf(tm.get("plural") == null ? singular + "s" : tm.get("plural"));
        } else if (term != null) {
            singular = String.valueOf(term);
            plural = singular + "s";
        } else {
            return template;
        }
        String out = template;
        out = out.replace("{" + singularPlaceholder + "}", singular);
        out = out.replace("{" + pluralPlaceholder + "}", plural);
        out = out.replace("{" + singularPlaceholder + ".lower}", singular.toLowerCase());
        out = out.replace("{" + pluralPlaceholder + ".lower}", plural.toLowerCase());
        // Also support {groups} style when singularPlaceholder is group
        if ("group".equals(singularPlaceholder)) {
            out = out.replace("{groups}", plural);
            out = out.replace("{groups.lower}", plural.toLowerCase());
        }
        if ("device".equals(singularPlaceholder)) {
            out = out.replace("{devices}", plural);
            out = out.replace("{devices.lower}", plural.toLowerCase());
        }
        return out;
    }
}
