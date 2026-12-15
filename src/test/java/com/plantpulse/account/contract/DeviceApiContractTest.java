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
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DeviceApiContractTest {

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
    void pageDevicesReturnsPagedShape() throws Exception {
        MvcResult result = mockMvc.perform(get("/accounts/devices/page")
                        .param("page", "0")
                        .param("size", "20")
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").exists())
                .andExpect(jsonPath("$.totalPages").exists())
                .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.path("items").isArray()).isTrue();
    }

    @Test
    void restoreDeviceCascadesArchivedParentGroup() throws Exception {
        String suffix = String.valueOf(System.currentTimeMillis());
        String groupCode = "DEV-CAS-" + suffix;
        MvcResult groupCreate = mockMvc.perform(post(Names.accountsGroups())
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"%s","name":"Cascade test","kind":"STP","timezone":"UTC"}
                                """.formatted(groupCode)))
                .andExpect(status().isOk())
                .andReturn();
        long groupId = objectMapper.readTree(groupCreate.getResponse().getContentAsString()).path("id").asLong();

        String deviceCode = "DEV-" + suffix;
        MvcResult create = mockMvc.perform(post(Names.accountsGroupDevices(groupId))
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"deviceCode":"%s","deviceType":"GATEWAY","model":"t"}
                                """.formatted(deviceCode)))
                .andExpect(status().isOk())
                .andReturn();
        long deviceId = objectMapper.readTree(create.getResponse().getContentAsString()).path("id").asLong();

        // Archive device individually first, then archive parent group
        mockMvc.perform(post("/accounts/devices/" + deviceId + "/archive")
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(Names.STATUS_ARCHIVED));

        mockMvc.perform(post(Names.accountsGroup(String.valueOf(groupId)) + "/archive")
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(Names.STATUS_ARCHIVED));

        mockMvc.perform(post("/accounts/devices/" + deviceId + "/restore")
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(Names.STATUS_ACTIVE))
                .andExpect(jsonPath("$.parentGroupRestored").value(true));

        mockMvc.perform(get(Names.accountsGroup(String.valueOf(groupId)))
                        .header("Authorization", "Bearer " + userJwt)
                        .header("Host", ContractAuth.HOST))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(Names.STATUS_ACTIVE));
    }
}
