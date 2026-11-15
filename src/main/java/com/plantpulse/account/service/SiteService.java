package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateSiteRequest;
import com.plantpulse.account.dto.SiteResponse;
import com.plantpulse.account.dto.UpdateSiteRequest;

import java.util.List;
import java.util.UUID;

public interface SiteService {
    SiteResponse create(Long accountId, CreateSiteRequest request);
    List<SiteResponse> list(Long accountId, Long userId, boolean includeArchived);
    List<SiteResponse> listAllForAccount(Long accountId, boolean includeArchived);
    SiteResponse getById(Long accountId, UUID siteId);
    SiteResponse getByCode(Long accountId, String code);
    SiteResponse update(Long accountId, UUID siteId, UpdateSiteRequest request);
    SiteResponse archive(Long accountId, UUID siteId);
}
