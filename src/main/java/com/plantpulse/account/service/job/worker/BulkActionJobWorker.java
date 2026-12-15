package com.plantpulse.account.service.job.worker;

import com.plantpulse.account.bulk.BulkJobService;
import com.plantpulse.account.domain.BatchJobType;
import com.plantpulse.account.service.job.BaseWorker;
import org.springframework.stereotype.Component;

import java.util.Map;

/** Runs a stored {@code bulk_jobs} row for any entity type; {@code jobId} is the bulk job id. */
@Component
public class BulkActionJobWorker extends BaseWorker {

    private final BulkJobService bulkJobService;

    public BulkActionJobWorker(BulkJobService bulkJobService) {
        this.bulkJobService = bulkJobService;
    }

    @Override
    protected void doProcessJob(Long jobId, Long accountId, Map<String, Object> metadata) {
        bulkJobService.runJob(jobId);
    }

    @Override
    public BatchJobType getJobType() {
        return BatchJobType.BULK_ACTION;
    }
}
