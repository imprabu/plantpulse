package com.plantpulse.account.service;

import com.plantpulse.account.dto.SigninRequest;
import com.plantpulse.account.dto.SigninResponse;
import com.plantpulse.account.model.ClientType;

public interface SigninService {
    
    SigninResponse signinWithSession(Long accountId, String domain, SigninRequest request, String userAgent, String ipAddress, ClientType clientType);
}

