package com.plantpulse.account.service;

import com.plantpulse.account.dto.ActivationRequest;

public interface ActivationService {
    void activateUser(Long accountId, ActivationRequest request, String country);
}
