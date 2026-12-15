package com.plantpulse.account.bulk;

import lombok.Builder;
import lombok.Data;

import java.time.OffsetDateTime;
import java.util.List;

@Data
@Builder
public class BulkJobDto {
    private Long id;
    private String entityType;
    private String action;
    private BulkJobStatus status;
    private int total;
    private int processed;
    private int succeeded;
    private int failed;
    private int skipped;
    private List<BulkItemResult> results;
    private OffsetDateTime createdAt;
    private OffsetDateTime startedAt;
    private OffsetDateTime finishedAt;

    public static BulkJobDto from(BulkJob job, boolean includeResults) {
        return BulkJobDto.builder()
                .id(job.getId())
                .entityType(job.getEntityType())
                .action(job.getAction())
                .status(job.getStatus())
                .total(job.getTotal())
                .processed(job.getProcessed())
                .succeeded(job.getSucceeded())
                .failed(job.getFailed())
                .skipped(job.getSkipped())
                .results(includeResults ? job.getResults() : null)
                .createdAt(job.getCreatedAt())
                .startedAt(job.getStartedAt())
                .finishedAt(job.getFinishedAt())
                .build();
    }
}
