package com.plantpulse.account.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plantpulse.account.dto.ActivationRequest;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.UserRepository;
import com.plantpulse.account.service.ActivationTokenService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.support.TestMemberships;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ActivationControllerTest {

    private static final String OWNER = "owner@activation.test";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private AccountRepository accountRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private MembershipRepository membershipRepository;
    @Autowired private RoleService roleService;
    @Autowired private ActivationTokenService activationTokenService;

    private Account account;
    private User owner;

    @BeforeEach
    void setUp() {
        account = new Account();
        account.setRegion("IN");
        account.setDomain("activationco");
        account.setPlan(PlanType.TRIAL);
        account.setStatus(AccountStatus.ACTIVE);
        accountRepository.save(account);

        owner = new User();
        owner.setAccount(account);
        owner.setEmailAddress(OWNER);
        owner.setStatus(UserStatus.INSERTED);
        userRepository.save(owner);
        TestMemberships.grantAccountAdmin(roleService, membershipRepository, account, owner);
    }

    private ActivationRequest request(String email) {
        ActivationRequest r = new ActivationRequest();
        r.setEmailAddress(email);
        r.setFirstName("Alice");
        r.setLastName("Owner");
        r.setPhoneNumber("+91-9876543210");
        r.setPassword("P@ssw0rd123");
        r.setRetypePassword("P@ssw0rd123");
        return r;
    }

    @Test
    void activationValidationFailureReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/accounts/activate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new ActivationRequest())))
            .andExpect(status().isBadRequest())
            .andExpect(content().json("{\"status\":400,\"error\":\"Bad Request\",\"message\":\"Validation failed\",\"code\":\"error.validation\",\"path\":\"/accounts/activate\"}"));
    }

    @Test
    void activationWithoutTokenIsRejectedEvenOnTenantHost() throws Exception {
        mockMvc.perform(post("/accounts/activate")
                .header("Host", "activationco.localhost")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request(OWNER))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("error.activation.token.invalid"));

        assertThat(userRepository.findById(owner.getId()).orElseThrow().getStatus()).isEqualTo(UserStatus.INSERTED);
    }

    @Test
    void activationWithoutTokenCannotCreateNewAccountAdmin() throws Exception {
        mockMvc.perform(post("/accounts/activate")
                .header("Host", "activationco.localhost")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request("attacker@evil.test"))))
            .andExpect(status().isBadRequest());

        assertThat(userRepository.findByAccountIdAndEmailAddress(account.getId(), "attacker@evil.test")).isEmpty();
    }

    @Test
    void activationWithUnknownTokenIsRejected() throws Exception {
        mockMvc.perform(post("/accounts/activate").param("token", "not-a-real-token")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request(OWNER))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("error.activation.token.invalid"));
    }

    @Test
    void activationTokenForAnotherEmailIsRejected() throws Exception {
        String token = activationTokenService.generateToken(OWNER, account.getId()).getToken();

        mockMvc.perform(post("/accounts/activate").param("token", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request("someone-else@activation.test"))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("error.activation.email.mismatch"));
    }

    @Test
    void activationWithValidTokenActivatesOwner() throws Exception {
        String token = activationTokenService.generateToken(OWNER, account.getId()).getToken();

        mockMvc.perform(post("/accounts/activate").param("token", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request(OWNER))))
            .andExpect(status().isOk());

        assertThat(userRepository.findById(owner.getId()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);
    }
}
