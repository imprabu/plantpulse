package com.plantpulse.account.bundle;

import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import org.yaml.snakeyaml.Yaml;

import java.io.InputStream;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Loads bundle YAML from {@code classpath:bundles/}. Files starting with {@code _} are meta/base only.
 * Full validation against {@code _meta.yml} lands with the Phase 5 validator; this registry deep-merges
 * {@code extends} and exposes enabled verticals for signup / Channel.
 */
@Component
public class BundleRegistry {

    private final Map<String, BundleDefinition> byCode = new ConcurrentHashMap<>();

    public BundleRegistry() {
        reload();
    }

    public final void reload() {
        byCode.clear();
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource[] resources = resolver.getResources("classpath:bundles/*.yml");
            Yaml yaml = new Yaml();
            Map<String, Map<String, Object>> files = new LinkedHashMap<>();
            for (Resource resource : resources) {
                String filename = resource.getFilename();
                if (filename == null) {
                    continue;
                }
                try (InputStream in = resource.getInputStream()) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> doc = yaml.load(in);
                    if (doc != null) {
                        files.put(filename.replace(".yml", ""), doc);
                    }
                }
            }
            Map<String, Object> base = files.getOrDefault("_base", Map.of());
            Map<String, Object> meta = files.getOrDefault("_meta", Map.of());
            BundleValidator validator = new BundleValidator(meta, base);
            for (Map.Entry<String, Map<String, Object>> e : files.entrySet()) {
                String key = e.getKey();
                if (key.startsWith("_")) {
                    continue;
                }
                Map<String, Object> merged = deepMerge(copyMap(base), e.getValue());
                Map<String, Object> validated = validator.applyDefaultsAndValidate(merged);
                String code = String.valueOf(validated.get("code"));
                BundleDefinition def = toDefinition(validated);
                byCode.put(code, def);
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to load bundles from classpath:bundles/", ex);
        }
    }

    public Optional<BundleDefinition> find(String code) {
        return Optional.ofNullable(byCode.get(code));
    }

    public Collection<BundleDefinition> enabled() {
        return byCode.values().stream().filter(BundleDefinition::enabled).toList();
    }

    public BundleDefinition require(String code) {
        return find(code).orElseThrow(() -> new IllegalArgumentException("Unknown bundle: " + code));
    }

    @SuppressWarnings("unchecked")
    private static BundleDefinition toDefinition(Map<String, Object> merged) {
        boolean enabled = merged.get("enabled") == null || Boolean.TRUE.equals(merged.get("enabled"));
        int version = merged.get("version") instanceof Number n ? n.intValue() : 1;
        return new BundleDefinition(
                String.valueOf(merged.get("code")),
                version,
                String.valueOf(merged.getOrDefault("name", "")),
                String.valueOf(merged.getOrDefault("description", "")),
                String.valueOf(merged.getOrDefault("icon", "")),
                enabled,
                (Map<String, Object>) merged.getOrDefault("terminology", Map.of()),
                (List<Map<String, Object>>) merged.getOrDefault("groupKinds", List.of()),
                (List<Map<String, Object>>) merged.getOrDefault("metrics", List.of()),
                (List<Map<String, Object>>) merged.getOrDefault("deviceTypes", List.of()),
                (Map<String, Object>) merged.getOrDefault("features", Map.of()),
                merged
        );
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> deepMerge(Map<String, Object> base, Map<String, Object> overlay) {
        for (Map.Entry<String, Object> e : overlay.entrySet()) {
            Object bv = base.get(e.getKey());
            Object ov = e.getValue();
            if (bv instanceof Map<?, ?> bm && ov instanceof Map<?, ?> om) {
                Map<String, Object> child = copyMap((Map<String, Object>) bm);
                deepMerge(child, (Map<String, Object>) om);
                base.put(e.getKey(), child);
            } else {
                base.put(e.getKey(), ov);
            }
        }
        return base;
    }

    private static Map<String, Object> copyMap(Map<String, Object> src) {
        return new LinkedHashMap<>(src);
    }
}
