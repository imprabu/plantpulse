package com.plantpulse.account.bulk;

/** Who a bulk run acts for; the worker rebuilds it from the stored job. */
public record BulkContext(Long accountId, Long userId) {
}
