package com.plantpulse.account.service.job.worker;

import com.plantpulse.account.domain.BatchJobType;
import com.plantpulse.account.service.GroupPurgeService;
import com.plantpulse.account.service.job.BaseWorker;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/** Hard-deletes sites (and all their devices) archived longer than the retention window. */
@Component
public class DataCleanupJobWorker extends BaseWorker {

    private final GroupPurgeService groupPurgeService;

    public DataCleanupJobWorker(GroupPurgeService groupPurgeService) {
        this.groupPurgeService = groupPurgeService;
    }

    /** Entry point for the JobRunr recurring job; must stay public and argument-free. */
    public void runScheduledPurge() {
        processJob(0L, null, new HashMap<>());
    }

    @Override
    protected void doProcessJob(Long jobId, Long accountId, Map<String, Object> metadata) {
        int purged = groupPurgeService.purgeExpired();
        logger.info("[DATA-CLEANUP] Purged {} expired archived sites", purged);
    }

    @Override
    public BatchJobType getJobType() {
        return BatchJobType.DATA_CLEANUP;
    }
}
