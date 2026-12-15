package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateGroupKindRequest;
import com.plantpulse.account.dto.GroupKindResponse;

import java.util.List;

public interface GroupKindService {
    List<GroupKindResponse> listForAccount(Long accountId);
    GroupKindResponse createCustom(Long accountId, CreateGroupKindRequest request);
    GroupKindResponse deactivateCustom(Long accountId, Long kindId);
}
