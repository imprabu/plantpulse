package com.plantpulse.account.controller;

import com.plantpulse.account.dto.ActivationRequest;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.model.PlanType;
import com.plantpulse.account.repository.AccountRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ActivationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AccountRepository accountRepository;

    @BeforeEach
    void setUp() {
        Account account = new Account();
        account.setDomain("localhost");
        account.setPlan(PlanType.TRIAL);
        account.setStatus(AccountStatus.ACTIVE);
        accountRepository.save(account);
    }

    @Test
    void activationValidationFailureReturnsBadRequest() throws Exception {
        ActivationRequest request = new ActivationRequest();

        mockMvc.perform(post("/account/activate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isBadRequest())
            .andExpect(content().json("{\"status\":400,\"error\":\"Bad Request\",\"message\":\"Validation failed\",\"code\":\"error.validation\",\"path\":\"/account/activate\"}"));
    }
}
