package com.plantpulse.account.contract;

import com.fasterxml.jackson.databind.JsonNode;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * API contract coverage for group (today: group) endpoints using {@link Names}.
 * Phase 2 flips Names; these assertions stay stable.
 *
 * Note: Channel authorize can invalidate the user session, so Channel calls mint a
 * fresh user JWT (and Channel JWT) inside the Channel-specific tests only.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GroupApiContractTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private UserCredentialRepository userCredentialRepository;

    private String userJwt;

    @BeforeEach
    void signIn() throws Exception {
        ContractAuth.alignSeedPassword(userRepository, userCredentialRepository);
        userJwt = ContractAuth.signIn(mockMvc, objectMapper);
    }

    @Test
    void listGroupsReturnsArrayWithCodeFields() throws Exception {
        MvcResult result = mockMvc.perform(get(Names.accountsGroups())
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode arr = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(arr.isArray()).isTrue();
        assertThat(arr.size()).isGreaterThan(0);
        JsonNode first = arr.get(0);
        assertThat(first.has("code")).isTrue();
        assertThat(first.has("id")).isTrue();
        assertThat(first.has("status")).isTrue();
    }

    @Test
    void getGroupByCodePlant01() throws Exception {
        mockMvc.perform(get(Names.accountsGroup(ContractAuth.SEED_GROUP_CODE))
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(ContractAuth.SEED_GROUP_CODE))
                .andExpect(jsonPath("$.status").value(Names.STATUS_ACTIVE));
    }

    @Test
    void channelListGroups() throws Exception {
        // Fresh user JWT: Channel authorize is session-sensitive across tests.
        String channelJwt = ContractAuth.channelJwt();
        mockMvc.perform(get(Names.channelGroups())
                        .header("Authorization", "Bearer " + channelJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void channelGetGroupByCode() throws Exception {
        String channelJwt = ContractAuth.channelJwt();
        mockMvc.perform(get(Names.channelGroup(ContractAuth.SEED_GROUP_CODE))
                        .header("Authorization", "Bearer " + channelJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(ContractAuth.SEED_GROUP_CODE));
    }

    @Test
    void listDevicesForGroup() throws Exception {
        mockMvc.perform(get("/accounts/devices")
                        .param(Names.GROUP_CODE_FIELD, ContractAuth.SEED_GROUP_CODE)
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void customFieldsEndpoint() throws Exception {
        mockMvc.perform(get(Names.accountsCustomFields())
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void groupKindsEndpoint() throws Exception {
        mockMvc.perform(get(Names.accountsGroupKinds())
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void sessionContainsGroupScopeVocabulary() throws Exception {
        MvcResult result = mockMvc.perform(get("/accounts/session")
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andReturn();
        String body = result.getResponse().getContentAsString();
        assertThat(body).containsAnyOf(Names.SCOPE_ALL, Names.SCOPE_SELECTED, Names.GROUP_SCOPE_FIELD, "role");
    }

    @Test
    void unknownGroupReturnsNotFoundKey() throws Exception {
        mockMvc.perform(get(Names.accountsGroup("NO-SUCH-GROUP-XYZ"))
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().is4xxClientError())
                .andExpect(jsonPath("$.code").value(Names.ERR_NOTFOUND));
    }
}
