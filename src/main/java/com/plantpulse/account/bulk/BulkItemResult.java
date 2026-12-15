package com.plantpulse.account.bulk;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class BulkItemResult {
    public enum Status { SUCCEEDED, FAILED, SKIPPED }

    private Long id;
    /** Human-readable identifier, e.g. a group code. */
    private String label;
    private Status status;
    private String error;
    /** Handler-specific extras, e.g. {@code affectedDeviceCount}. */
    private Map<String, Object> details;

    public static BulkItemResult succeeded(Long id, String label, Map<String, Object> details) {
        return new BulkItemResult(id, label, Status.SUCCEEDED, null, details);
    }

    public static BulkItemResult skipped(Long id, String label, String reason) {
        return new BulkItemResult(id, label, Status.SKIPPED, reason, null);
    }

    public static BulkItemResult failed(Long id, String label, String error) {
        return new BulkItemResult(id, label, Status.FAILED, error, null);
    }
}
