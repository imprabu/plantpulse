package com.plantpulse.account.bulk;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Plugs one entity type into the generic bulk framework. Register as a Spring bean;
 * {@link BulkActionRegistry} picks it up by {@link #entityType()}.
 */
public interface BulkActionHandler {

    /** Upper-case entity type, e.g. {@code SITE}. Must be unique across handlers. */
    String entityType();

    /** Supported upper-case actions, e.g. {@code ARCHIVE}, {@code MODIFY}. */
    Set<String> actions();

    /** Privilege the caller needs for {@code action}, e.g. {@code group.update}. */
    String requiredPrivilege(String action);

    /** Privilege needed to read job progress for this entity type, e.g. {@code group.view}. */
    String viewPrivilege();

    /** Rejects bad input for the whole request with an {@code ApiException}. */
    void validatePayload(BulkContext ctx, String action, Map<String, Object> payload);

    /** Splits ids into allowed and denied; runs at submit time, before anything is enqueued. */
    AuthorizedTargets authorize(BulkContext ctx, List<Long> ids);

    /**
     * Applies {@code action} to one item inside its own transaction. Throwing marks the item FAILED
     * and rolls back only that item. {@code label} is null on worker runs; handlers fill it in.
     */
    BulkItemResult apply(BulkContext ctx, String action, Long id, String label, Map<String, Object> payload);
}
