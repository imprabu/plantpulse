package com.plantpulse.account.service;

import com.plantpulse.account.dto.*;

import java.util.List;
import java.util.Map;

public interface IntegrationService {
    IntegrationResponse create(Long accountId, Long userId, CreateIntegrationRequest request);

    List<IntegrationResponse> list(Long accountId, Long userId, boolean includeArchived, boolean includeSecrets);

    IntegrationResponse get(Long accountId, Long userId, Long id, boolean includeSecrets);

    IntegrationResponse update(Long accountId, Long userId, Long id, UpdateIntegrationRequest request);

    IntegrationResponse putSecrets(Long accountId, Long userId, Long id, Map<String, String> secrets);

    IntegrationResponse halt(Long accountId, Long userId, Long id, HaltResumeRequest request);

    IntegrationResponse resume(Long accountId, Long userId, Long id, HaltResumeRequest request);

    IntegrationResponse archive(Long accountId, Long userId, Long id);
}
