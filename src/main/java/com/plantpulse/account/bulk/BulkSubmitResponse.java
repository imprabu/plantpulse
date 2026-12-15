package com.plantpulse.account.bulk;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class BulkSubmitResponse {
    public enum Mode { SYNC, ASYNC }

    private Mode mode;
    /** Set when {@link Mode#ASYNC}; poll {@code GET /accounts/bulk-jobs/{jobId}}. */
    private Long jobId;
    /** Set when {@link Mode#SYNC}. */
    private List<BulkItemResult> results;

    public static BulkSubmitResponse sync(List<BulkItemResult> results) {
        return new BulkSubmitResponse(Mode.SYNC, null, results);
    }

    public static BulkSubmitResponse async(Long jobId) {
        return new BulkSubmitResponse(Mode.ASYNC, jobId, null);
    }
}
