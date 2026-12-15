package com.plantpulse.account.controller;

import com.plantpulse.account.bulk.BulkContext;
import com.plantpulse.account.bulk.BulkJobDto;
import com.plantpulse.account.bulk.BulkJobService;
import com.plantpulse.account.bulk.BulkRequest;
import com.plantpulse.account.bulk.BulkSubmitResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Generic bulk actions for any registered entity type (see {@code BulkActionHandler}). */
@RestController
@RequestMapping({"/accounts/bulk-jobs", "/api/accounts/bulk-jobs"})
public class BulkJobController {

    private final BulkJobService bulkJobService;

    public BulkJobController(BulkJobService bulkJobService) {
        this.bulkJobService = bulkJobService;
    }

    /** 200 with per-item results when run inline; 202 with {@code jobId} when queued. */
    @PostMapping
    public ResponseEntity<BulkSubmitResponse> submit(@RequestAttribute("accountId") Long accountId,
                                                     @RequestAttribute("userId") Long userId,
                                                     @Valid @RequestBody BulkRequest request) {
        BulkSubmitResponse response = bulkJobService.submit(new BulkContext(accountId, userId), request);
        HttpStatus status = response.getMode() == BulkSubmitResponse.Mode.ASYNC ? HttpStatus.ACCEPTED : HttpStatus.OK;
        return ResponseEntity.status(status).body(response);
    }

    @GetMapping("/{jobId}")
    public ResponseEntity<BulkJobDto> get(@RequestAttribute("accountId") Long accountId,
                                          @RequestAttribute("userId") Long userId,
                                          @PathVariable Long jobId) {
        return ResponseEntity.ok(bulkJobService.get(new BulkContext(accountId, userId), jobId));
    }

    @GetMapping
    public ResponseEntity<List<BulkJobDto>> recent(@RequestAttribute("accountId") Long accountId,
                                                   @RequestAttribute("userId") Long userId,
                                                   @RequestParam(required = false) String entityType,
                                                   @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(bulkJobService.recent(new BulkContext(accountId, userId), entityType, limit));
    }
}
