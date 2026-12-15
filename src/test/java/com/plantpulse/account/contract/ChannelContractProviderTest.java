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

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Provider side of the shared Channel contract fixtures under {@code contract/channel/}.
 * Asserts live Channel responses contain the checked-in required keys.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ChannelContractProviderTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private UserCredentialRepository userCredentialRepository;

    @BeforeEach
    void alignPassword() throws Exception {
        ContractAuth.alignSeedPassword(userRepository, userCredentialRepository);
    }

    @Test
    void channelSiteByCodeMatchesFixtureKeys() throws Exception {
        String channelJwt = ContractAuth.channelJwt();
        MvcResult live = mockMvc.perform(get(Names.channelGroup(ContractAuth.SEED_GROUP_CODE))
                        .header("Authorization", "Bearer " + channelJwt))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode liveNode = objectMapper.readTree(live.getResponse().getContentAsString());

        Path fixture = Path.of("contract/channel/group-by-code.json");
        if (!Files.exists(fixture)) {
            fixture = Path.of("..").resolve("contract/channel/group-by-code.json").normalize();
        }
        assertThat(Files.exists(fixture)).as("contract/channel/group-by-code.json").isTrue();
        JsonNode expected = objectMapper.readTree(Files.readString(fixture));
        expected.fieldNames().forEachRemaining(field ->
                assertThat(liveNode.has(field)).as("missing field " + field).isTrue());
        assertThat(liveNode.path("code").asText()).isEqualTo(ContractAuth.SEED_GROUP_CODE);
    }
}
