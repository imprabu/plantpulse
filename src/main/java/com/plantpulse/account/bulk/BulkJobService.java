package com.plantpulse.account.bulk;

import com.plantpulse.account.domain.BatchJobType;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.job.JobQueueService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.*;

/**
 * Entity-agnostic bulk runner. Small batches run inline; larger ones are stored in {@code bulk_jobs}
 * and processed by {@code BulkActionJobWorker} on the worker JVM.
 */
@Service
public class BulkJobService {

    private static final Logger logger = LoggerFactory.getLogger(BulkJobService.class);
    private static final int PROGRESS_FLUSH_EVERY = 5;

    private final BulkActionRegistry registry;
    private final BulkJobRepository jobRepository;
    private final AuthorizationService authorizationService;
    private final JobQueueService jobQueueService;
    private final MessageSource messageSource;
    private final TransactionTemplate itemTx;
    private final int syncThreshold;
    private final int maxItems;

    public BulkJobService(BulkActionRegistry registry,
                          BulkJobRepository jobRepository,
                          AuthorizationService authorizationService,
                          @Lazy JobQueueService jobQueueService,
                          MessageSource messageSource,
                          PlatformTransactionManager transactionManager,
                          @Value("${plantpulse.bulk.sync-threshold:5}") int syncThreshold,
                          @Value("${plantpulse.bulk.max-items:200}") int maxItems) {
        this.registry = registry;
        this.jobRepository = jobRepository;
        this.authorizationService = authorizationService;
        this.jobQueueService = jobQueueService;
        this.messageSource = messageSource;
        this.itemTx = new TransactionTemplate(transactionManager);
        this.itemTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.syncThreshold = syncThreshold;
        this.maxItems = maxItems;
    }

    public int getSyncThreshold() {
        return syncThreshold;
    }

    public BulkSubmitResponse submit(BulkContext ctx, BulkRequest request) {
        BulkActionHandler handler = registry.require(request.getEntityType());
        String action = BulkActionRegistry.normalize(request.getAction());
        if (action == null || !handler.actions().contains(action)) {
            throw new ApiException("error.bulk.action.unsupported", String.valueOf(request.getAction()), handler.entityType());
        }
        requirePrivilege(ctx, handler.requiredPrivilege(action));

        List<Long> ids = dedupe(request.getIds());
        if (ids.isEmpty()) {
            throw new ApiException("error.bulk.empty");
        }
        if (ids.size() > maxItems) {
            throw new ApiException("error.bulk.too_many", maxItems);
        }
        Map<String, Object> payload = request.getPayload() == null ? Map.of() : request.getPayload();
        handler.validatePayload(ctx, action, payload);

        AuthorizedTargets targets = handler.authorize(ctx, ids);

        if (ids.size() <= syncThreshold) {
            List<BulkItemResult> results = new ArrayList<>(targets.denied());
            for (Long id : targets.allowed()) {
                results.add(runItem(handler, ctx, action, id, targets.labels().get(id), payload));
            }
            return BulkSubmitResponse.sync(orderLike(ids, results));
        }

        BulkJob job = new BulkJob();
        job.setAccountId(ctx.accountId());
        job.setRequestedByUserId(ctx.userId());
        job.setEntityType(handler.entityType());
        job.setAction(action);
        job.setPayload(new LinkedHashMap<>(payload));
        job.setTargetIds(new ArrayList<>(targets.allowed()));
        job.setStatus(BulkJobStatus.QUEUED);
        job.setTotal(ids.size());
        job.setResults(new ArrayList<>(targets.denied()));
        job.setProcessed(targets.denied().size());
        job.setFailed(targets.denied().size());
        job = jobRepository.save(job);

        if (targets.allowed().isEmpty()) {
            finish(job);
            return BulkSubmitResponse.async(job.getId());
        }
        jobQueueService.enqueueJob(BatchJobType.BULK_ACTION, job.getId(), ctx.accountId(), Map.of());
        return BulkSubmitResponse.async(job.getId());
    }

    /** Worker entry point; safe to re-run after a crash (already-processed ids are skipped). */
    public void runJob(Long jobId) {
        BulkJob job = jobRepository.findById(jobId).orElse(null);
        if (job == null) {
            logger.warn("[BULK] Job {} not found", jobId);
            return;
        }
        if (job.getStatus().isTerminal()) {
            return;
        }
        BulkActionHandler handler = registry.require(job.getEntityType());
        BulkContext ctx = new BulkContext(job.getAccountId(), job.getRequestedByUserId());
        Map<String, Object> payload = job.getPayload() == null ? Map.of() : job.getPayload();

        job.setStatus(BulkJobStatus.RUNNING);
        if (job.getStartedAt() == null) {
            job.setStartedAt(OffsetDateTime.now());
        }
        job = jobRepository.save(job);

        Set<Long> done = new HashSet<>();
        for (BulkItemResult r : job.getResults()) {
            done.add(r.getId());
        }
        int sinceFlush = 0;
        for (Long id : job.getTargetIds()) {
            if (done.contains(id)) {
                continue;
            }
            BulkItemResult result = runItem(handler, ctx, job.getAction(), id, null, payload);
            record(job, result);
            if (++sinceFlush >= PROGRESS_FLUSH_EVERY) {
                job = jobRepository.save(job);
                sinceFlush = 0;
            }
        }
        finish(job);
    }

    public BulkJobDto get(BulkContext ctx, Long jobId) {
        BulkJob job = jobRepository.findByIdAndAccountId(jobId, ctx.accountId())
                .orElseThrow(() -> new ApiException("error.bulk.job.notfound", String.valueOf(jobId)));
        requirePrivilege(ctx, registry.require(job.getEntityType()).viewPrivilege());
        return BulkJobDto.from(job, true);
    }

    public List<BulkJobDto> recent(BulkContext ctx, String entityType, int limit) {
        int size = Math.max(1, Math.min(limit, 50));
        List<BulkJob> jobs;
        if (entityType == null || entityType.isBlank()) {
            jobs = jobRepository.findByAccountIdOrderByCreatedAtDesc(ctx.accountId(), PageRequest.of(0, size));
        } else {
            BulkActionHandler handler = registry.require(entityType);
            requirePrivilege(ctx, handler.viewPrivilege());
            jobs = jobRepository.findByAccountIdAndEntityTypeOrderByCreatedAtDesc(ctx.accountId(), handler.entityType(), PageRequest.of(0, size));
        }
        return jobs.stream()
                .filter(j -> entityType != null && !entityType.isBlank() || canView(ctx, j.getEntityType()))
                .map(j -> BulkJobDto.from(j, false))
                .toList();
    }

    private BulkItemResult runItem(BulkActionHandler handler, BulkContext ctx, String action, Long id,
                                   String label, Map<String, Object> payload) {
        try {
            BulkItemResult result = itemTx.execute(status -> handler.apply(ctx, action, id, label, payload));
            return result != null ? result : BulkItemResult.succeeded(id, label, null);
        } catch (ApiException e) {
            return BulkItemResult.failed(id, label, resolve(e));
        } catch (RuntimeException e) {
            logger.warn("[BULK] {} {} failed for id {}: {}", handler.entityType(), action, id, e.getMessage());
            return BulkItemResult.failed(id, label, "Unexpected error");
        }
    }

    private void record(BulkJob job, BulkItemResult result) {
        job.getResults().add(result);
        job.setProcessed(job.getProcessed() + 1);
        switch (result.getStatus()) {
            case SUCCEEDED -> job.setSucceeded(job.getSucceeded() + 1);
            case SKIPPED -> job.setSkipped(job.getSkipped() + 1);
            case FAILED -> job.setFailed(job.getFailed() + 1);
        }
    }

    private void finish(BulkJob job) {
        if (job.getFailed() == 0) {
            job.setStatus(BulkJobStatus.SUCCEEDED);
        } else if (job.getSucceeded() + job.getSkipped() == 0) {
            job.setStatus(BulkJobStatus.FAILED);
        } else {
            job.setStatus(BulkJobStatus.PARTIAL);
        }
        job.setFinishedAt(OffsetDateTime.now());
        jobRepository.save(job);
    }

    private void requirePrivilege(BulkContext ctx, String privilege) {
        if (ctx.userId() == null || ctx.accountId() == null
                || !authorizationService.hasPrivilege(ctx.userId(), ctx.accountId(), privilege)) {
            throw new ApiException("error.authorization", "Insufficient permissions");
        }
    }

    private boolean canView(BulkContext ctx, String entityType) {
        try {
            return authorizationService.hasPrivilege(ctx.userId(), ctx.accountId(), registry.require(entityType).viewPrivilege());
        } catch (ApiException e) {
            return false;
        }
    }

    private String resolve(ApiException e) {
        try {
            return messageSource.getMessage(e.getMessageKey(), e.getArgs(), Locale.ENGLISH);
        } catch (RuntimeException ignored) {
            return e.getMessageKey();
        }
    }

    private static List<Long> dedupe(List<Long> ids) {
        if (ids == null) {
            return List.of();
        }
        return new ArrayList<>(new LinkedHashSet<>(ids.stream().filter(Objects::nonNull).toList()));
    }

    private static List<BulkItemResult> orderLike(List<Long> ids, List<BulkItemResult> results) {
        Map<Long, Integer> index = new HashMap<>();
        for (int i = 0; i < ids.size(); i++) {
            index.put(ids.get(i), i);
        }
        results.sort(Comparator.comparingInt(r -> index.getOrDefault(r.getId(), Integer.MAX_VALUE)));
        return results;
    }
}
