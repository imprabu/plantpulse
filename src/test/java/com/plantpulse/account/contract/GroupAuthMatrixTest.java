package com.plantpulse.account.contract;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plantpulse.account.repository.UserCredentialRepository;
import com.plantpulse.account.repository.UserRepository;
import com.plantpulse.account.support.Names;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Authorization matrix smoke: ACCOUNT_ADMIN (demo owner) can view groups;
 * unauthenticated callers are rejected.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GroupAuthMatrixTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private UserCredentialRepository userCredentialRepository;

    @BeforeEach
    void alignPassword() throws Exception {
        ContractAuth.alignSeedPassword(userRepository, userCredentialRepository);
    }

    @Test
    void unauthenticatedGroupListIsRejected() throws Exception {
        mockMvc.perform(get(Names.accountsGroups()).header("Host", ContractAuth.HOST))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void accountAdminCanListAndReadSeedGroup() throws Exception {
        String jwt = ContractAuth.signIn(mockMvc, objectMapper);
        mockMvc.perform(get(Names.accountsGroups())
                        .header("Authorization", "Bearer " + jwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk());
        mockMvc.perform(get(Names.accountsGroup(ContractAuth.SEED_GROUP_CODE))
                        .header("Authorization", "Bearer " + jwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk());
        mockMvc.perform(get("/accounts/devices")
                        .param(Names.GROUP_CODE_FIELD, ContractAuth.SEED_GROUP_CODE)
                        .header("Authorization", "Bearer " + jwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk());
    }

    @Test
    void privilegesIncludeGroupPrefix() throws Exception {
        String jwt = ContractAuth.signIn(mockMvc, objectMapper);
        MvcResult roles = mockMvc.perform(get("/accounts/roles")
                        .header("Authorization", "Bearer " + jwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(roles.getResponse().getContentAsString()).contains("ACCOUNT_ADMIN");

        MvcResult privs = mockMvc.perform(get("/accounts/privileges")
                        .header("Authorization", "Bearer " + jwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andReturn();
        String body = privs.getResponse().getContentAsString();
        assertThat(body).contains(Names.PRIV_VIEW);
        assertThat(body).contains(Names.PRIV_CREATE);
        assertThat(body).contains(Names.PRIV_ARCHIVE);
    }
}

