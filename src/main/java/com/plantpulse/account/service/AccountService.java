package com.plantpulse.account.service;

import com.plantpulse.account.dto.AccountInfoResponse;
import java.util.List;

public interface AccountService {

    AccountInfoResponse getAccountInfo(Long accountId, Long userId);
    
    /**
     * Get account information for Channel context without user-specific data
     * @param accountId the account ID
     * @return account information without user-specific fields
     */
    AccountInfoResponse getAccountInfoForChannel(Long accountId);
    
    /**
     * Get all accounts information
     * @return list of all accounts information without user-specific data
     */
    List<AccountInfoResponse> getAllAccounts();
}
