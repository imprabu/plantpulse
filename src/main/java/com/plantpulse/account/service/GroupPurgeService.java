package com.plantpulse.account.service;

import com.plantpulse.account.dto.GroupPurgeResponse;

import java.time.OffsetDateTime;
import java.util.List;

public interface GroupPurgeService {
    /** Hard-deletes sites archived before {@code cutoff} with all their devices. Returns the number of sites purged. */
    int purgeExpired(OffsetDateTime cutoff);

    /** Hard-deletes sites past the configured archive retention. */
    int purgeExpired();

    List<GroupPurgeResponse> listPurges(Long accountId, OffsetDateTime since);
}
