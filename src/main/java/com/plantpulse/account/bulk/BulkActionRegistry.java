package com.plantpulse.account.bulk;

import com.plantpulse.account.exception.ApiException;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

@Component
public class BulkActionRegistry {

    private final Map<String, BulkActionHandler> handlers;

    public BulkActionRegistry(List<BulkActionHandler> handlers) {
        Map<String, BulkActionHandler> byType = new TreeMap<>();
        for (BulkActionHandler handler : handlers) {
            String type = normalize(handler.entityType());
            BulkActionHandler previous = byType.putIfAbsent(type, handler);
            if (previous != null) {
                throw new IllegalStateException("Duplicate bulk handler for entity type " + type + ": "
                        + previous.getClass().getName() + " and " + handler.getClass().getName());
            }
        }
        this.handlers = Collections.unmodifiableMap(byType);
    }

    public BulkActionHandler require(String entityType) {
        BulkActionHandler handler = entityType == null ? null : handlers.get(normalize(entityType));
        if (handler == null) {
            throw new ApiException("error.bulk.entity.unsupported", String.valueOf(entityType));
        }
        return handler;
    }

    public Map<String, BulkActionHandler> all() {
        return handlers;
    }

    static String normalize(String value) {
        return value == null ? null : value.trim().toUpperCase(Locale.ROOT);
    }
}
