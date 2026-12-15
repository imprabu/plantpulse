package com.plantpulse.account.service;

import com.plantpulse.account.dto.DiscoverSigninResponse;
import com.plantpulse.account.dto.SigninRequest;
import com.plantpulse.account.dto.SigninResponse;
import com.plantpulse.account.model.ClientType;

public interface SigninService {
    
    SigninResponse signinWithSession(Long accountId, String domain, SigninRequest request, String userAgent, String ipAddress, ClientType clientType);

    /** Base-host discover: password check across accounts; returns continuationToken (no cookie). */
    DiscoverSigninResponse discover(SigninRequest request);

    /** Tenant-host completion using continuationToken (password optional). */
    SigninResponse signinWithContinuation(Long accountId, String domain, SigninRequest request,
                                          String userAgent, String ipAddress, ClientType clientType);
}

