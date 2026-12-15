package com.plantpulse.account.bulk;

import java.util.List;
import java.util.Map;

/**
 * @param allowed ids the caller may act on, in request order
 * @param denied  FAILED results for ids that are unknown or out of the caller's scope
 * @param labels  display label per allowed id (e.g. group code)
 */
public record AuthorizedTargets(List<Long> allowed, List<BulkItemResult> denied, Map<Long, String> labels) {
}
