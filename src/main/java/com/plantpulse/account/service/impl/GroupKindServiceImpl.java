package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.CreateGroupKindRequest;
import com.plantpulse.account.dto.GroupKindResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountGroupKind;
import com.plantpulse.account.model.IndustryGroupKind;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.AccountGroupKindRepository;
import com.plantpulse.account.repository.IndustryGroupKindRepository;
import com.plantpulse.account.service.GroupKindService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class GroupKindServiceImpl implements GroupKindService {

    private final AccountRepository accountRepository;
    private final IndustryGroupKindRepository industryGroupKindRepository;
    private final AccountGroupKindRepository accountGroupKindRepository;

    public GroupKindServiceImpl(AccountRepository accountRepository,
                               IndustryGroupKindRepository industryGroupKindRepository,
                               AccountGroupKindRepository accountGroupKindRepository) {
        this.accountRepository = accountRepository;
        this.industryGroupKindRepository = industryGroupKindRepository;
        this.accountGroupKindRepository = accountGroupKindRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupKindResponse> listForAccount(Long accountId) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound"));
        String industry = account.getIndustryType() != null ? account.getIndustryType() : "WaterUtilities";
        Map<String, GroupKindResponse> byCode = new LinkedHashMap<>();
        for (IndustryGroupKind k : industryGroupKindRepository.findByIndustryTypeAndActiveTrueOrderBySortOrderAsc(industry)) {
            byCode.put(k.getCode(), GroupKindResponse.builder()
                    .code(k.getCode()).label(k.getLabel()).source("INDUSTRY").id(k.getId()).build());
        }
        for (AccountGroupKind k : accountGroupKindRepository.findByAccountIdAndActiveTrueOrderByLabelAsc(accountId)) {
            byCode.put(k.getCode(), GroupKindResponse.builder()
                    .code(k.getCode()).label(k.getLabel()).source("ACCOUNT").id(k.getId()).build());
        }
        return new ArrayList<>(byCode.values());
    }

    @Override
    @Transactional
    public GroupKindResponse createCustom(Long accountId, CreateGroupKindRequest request) {
        if (!accountRepository.existsById(accountId)) {
            throw new ApiException("error.account.notfound");
        }
        String code = request.getCode().trim();
        if (accountGroupKindRepository.existsByAccountIdAndCode(accountId, code)) {
            throw new ApiException("error.group.kind.duplicate", code);
        }
        AccountGroupKind kind = new AccountGroupKind();
        kind.setAccountId(accountId);
        kind.setCode(code);
        kind.setLabel(request.getLabel().trim());
        kind.setActive(true);
        AccountGroupKind saved = accountGroupKindRepository.save(kind);
        return GroupKindResponse.builder()
                .id(saved.getId()).code(saved.getCode()).label(saved.getLabel()).source("ACCOUNT").build();
    }

    @Override
    @Transactional
    public GroupKindResponse deactivateCustom(Long accountId, Long kindId) {
        AccountGroupKind kind = accountGroupKindRepository.findByIdAndAccountId(kindId, accountId)
                .orElseThrow(() -> new ApiException("error.group.kind.notfound"));
        kind.setActive(false);
        accountGroupKindRepository.save(kind);
        return GroupKindResponse.builder()
                .id(kind.getId()).code(kind.getCode()).label(kind.getLabel()).source("ACCOUNT").build();
    }
}
