package com.plantpulse.account.bulk;

import com.plantpulse.account.domain.BatchJobType;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.job.JobQueueService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.support.StaticMessageSource;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.*;
import java.util.stream.LongStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class BulkJobServiceTest {

    @Mock private BulkJobRepository jobRepository;
    @Mock private AuthorizationService authorizationService;
    @Mock private JobQueueService jobQueueService;
    @Mock private PlatformTransactionManager transactionManager;

    private FakeHandler handler;
    private BulkJobService service;
    private final BulkContext ctx = new BulkContext(1L, 7L);

    @BeforeEach
    void setUp() {
        handler = new FakeHandler();
        StaticMessageSource messages = new StaticMessageSource();
        messages.addMessage("error.fake", Locale.ENGLISH, "Fake failure {0}");
        service = new BulkJobService(new BulkActionRegistry(List.of(handler)), jobRepository, authorizationService,
                jobQueueService, messages, transactionManager, 5, 200);
        when(authorizationService.hasPrivilege(eq(7L), eq(1L), anyString())).thenReturn(true);
        when(jobRepository.save(any(BulkJob.class))).thenAnswer(inv -> {
            BulkJob j = inv.getArgument(0);
            if (j.getId() == null) {
                j.setId(99L);
            }
            return j;
        });
    }

    @Test
    void fiveOrFewerRunInlineAndKeepRequestOrder() {
        handler.denied.add(3L);

        BulkSubmitResponse res = service.submit(ctx, new BulkRequest("fake", "touch", List.of(3L, 1L, 2L, 1L), null));

        assertEquals(BulkSubmitResponse.Mode.SYNC, res.getMode());
        assertEquals(List.of(3L, 1L, 2L), res.getResults().stream().map(BulkItemResult::getId).toList());
        assertEquals(BulkItemResult.Status.FAILED, res.getResults().get(0).getStatus());
        assertEquals(BulkItemResult.Status.SUCCEEDED, res.getResults().get(1).getStatus());
        assertEquals(List.of(1L, 2L), handler.applied);
        verifyNoInteractions(jobQueueService);
        verify(jobRepository, never()).save(any());
    }

    @Test
    void moreThanFiveQueueAJobWithOnlyAllowedTargets() {
        handler.denied.add(4L);
        List<Long> ids = LongStream.rangeClosed(1, 6).boxed().toList();

        BulkSubmitResponse res = service.submit(ctx, new BulkRequest("FAKE", "TOUCH", ids, Map.of("x", 1)));

        assertEquals(BulkSubmitResponse.Mode.ASYNC, res.getMode());
        assertEquals(99L, res.getJobId());
        ArgumentCaptor<BulkJob> saved = ArgumentCaptor.forClass(BulkJob.class);
        verify(jobRepository).save(saved.capture());
        BulkJob job = saved.getValue();
        assertEquals("FAKE", job.getEntityType());
        assertEquals("TOUCH", job.getAction());
        assertEquals(List.of(1L, 2L, 3L, 5L, 6L), job.getTargetIds());
        assertEquals(6, job.getTotal());
        assertEquals(1, job.getProcessed());
        assertEquals(1, job.getFailed());
        verify(jobQueueService).enqueueJob(BatchJobType.BULK_ACTION, 99L, 1L, Map.of());
        assertTrue(handler.applied.isEmpty());
    }

    @Test
    void rejectsUnknownEntityActionPrivilegeAndOversizedBatches() {
        assertThrows(ApiException.class, () -> service.submit(ctx, new BulkRequest("NOPE", "TOUCH", List.of(1L), null)));
        assertThrows(ApiException.class, () -> service.submit(ctx, new BulkRequest("FAKE", "DELETE", List.of(1L), null)));
        List<Long> tooMany = LongStream.rangeClosed(1, 201).boxed().toList();
        ApiException big = assertThrows(ApiException.class,
                () -> service.submit(ctx, new BulkRequest("FAKE", "TOUCH", tooMany, null)));
        assertEquals("error.bulk.too_many", big.getMessageKey());

        when(authorizationService.hasPrivilege(7L, 1L, "fake.update")).thenReturn(false);
        ApiException denied = assertThrows(ApiException.class,
                () -> service.submit(ctx, new BulkRequest("FAKE", "TOUCH", List.of(1L), null)));
        assertEquals("error.authorization", denied.getMessageKey());
    }

    @Test
    void runJobRecordsProgressAndPartialStatus() {
        handler.failing.add(2L);
        handler.skipping.add(3L);
        BulkJob job = queuedJob(List.of(1L, 2L, 3L, 4L, 5L, 6L));
        when(jobRepository.findById(99L)).thenReturn(Optional.of(job));

        service.runJob(99L);

        assertEquals(BulkJobStatus.PARTIAL, job.getStatus());
        assertEquals(6, job.getProcessed());
        assertEquals(4, job.getSucceeded());
        assertEquals(1, job.getFailed());
        assertEquals(1, job.getSkipped());
        assertNotNull(job.getStartedAt());
        assertNotNull(job.getFinishedAt());
        BulkItemResult failed = job.getResults().stream().filter(r -> r.getId() == 2L).findFirst().orElseThrow();
        assertEquals("Fake failure 2", failed.getError());
    }

    @Test
    void runJobSkipsItemsAlreadyProcessedAndTerminalJobs() {
        BulkJob job = queuedJob(List.of(1L, 2L));
        job.getResults().add(BulkItemResult.succeeded(1L, "one", null));
        job.setProcessed(1);
        job.setSucceeded(1);
        when(jobRepository.findById(99L)).thenReturn(Optional.of(job));

        service.runJob(99L);
        assertEquals(List.of(2L), handler.applied);
        assertEquals(BulkJobStatus.SUCCEEDED, job.getStatus());

        handler.applied.clear();
        service.runJob(99L);
        assertTrue(handler.applied.isEmpty());
    }

    @Test
    void getIsScopedToAccount() {
        when(jobRepository.findByIdAndAccountId(99L, 1L)).thenReturn(Optional.empty());
        ApiException e = assertThrows(ApiException.class, () -> service.get(ctx, 99L));
        assertEquals("error.bulk.job.notfound", e.getMessageKey());

        BulkJob job = queuedJob(List.of(1L));
        when(jobRepository.findByIdAndAccountId(99L, 1L)).thenReturn(Optional.of(job));
        assertEquals(99L, service.get(ctx, 99L).getId());
        verify(authorizationService).hasPrivilege(7L, 1L, "fake.view");
    }

    @Test
    void registryRejectsDuplicateEntityTypes() {
        assertThrows(IllegalStateException.class, () -> new BulkActionRegistry(List.of(new FakeHandler(), new FakeHandler())));
    }

    private BulkJob queuedJob(List<Long> targets) {
        BulkJob job = new BulkJob();
        job.setId(99L);
        job.setAccountId(1L);
        job.setRequestedByUserId(7L);
        job.setEntityType("FAKE");
        job.setAction("TOUCH");
        job.setTargetIds(new ArrayList<>(targets));
        job.setTotal(targets.size());
        job.setStatus(BulkJobStatus.QUEUED);
        return job;
    }

    static class FakeHandler implements BulkActionHandler {
        final Set<Long> denied = new HashSet<>();
        final Set<Long> failing = new HashSet<>();
        final Set<Long> skipping = new HashSet<>();
        final List<Long> applied = new ArrayList<>();

        @Override public String entityType() { return "FAKE"; }
        @Override public Set<String> actions() { return Set.of("TOUCH"); }
        @Override public String requiredPrivilege(String action) { return "fake.update"; }
        @Override public String viewPrivilege() { return "fake.view"; }
        @Override public void validatePayload(BulkContext ctx, String action, Map<String, Object> payload) { }

        @Override
        public AuthorizedTargets authorize(BulkContext ctx, List<Long> ids) {
            List<Long> allowed = new ArrayList<>();
            List<BulkItemResult> no = new ArrayList<>();
            Map<Long, String> labels = new HashMap<>();
            for (Long id : ids) {
                if (denied.contains(id)) {
                    no.add(BulkItemResult.failed(id, "item-" + id, "forbidden"));
                } else {
                    allowed.add(id);
                    labels.put(id, "item-" + id);
                }
            }
            return new AuthorizedTargets(allowed, no, labels);
        }

        @Override
        public BulkItemResult apply(BulkContext ctx, String action, Long id, String label, Map<String, Object> payload) {
            applied.add(id);
            if (failing.contains(id)) {
                throw new ApiException("error.fake", id);
            }
            if (skipping.contains(id)) {
                return BulkItemResult.skipped(id, label, "nothing to do");
            }
            return BulkItemResult.succeeded(id, label, null);
        }
    }
}
