package com.plantpulse.account.contract;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plantpulse.account.model.User;
import com.plantpulse.account.model.UserCredential;
import com.plantpulse.account.repository.UserCredentialRepository;
import com.plantpulse.account.repository.UserRepository;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Shared sign-in helpers for contract tests against the Liquibase demo seed (acmeplant). */
final class ContractAuth {

    static final String HOST = "acmeplant.localhost";
    static final String EMAIL = "owner@acmeplant.test";
    static final String PASSWORD = "P@ssw0rd123";
    static final String SEED_GROUP_CODE = "PLANT-01";
    /** Matches {@code application-test.properties} security.password.secret */
    private static final String TEST_PASSWORD_SECRET = "1234567890123456";

    private ContractAuth() {}

    /**
     * Demo seed hash was baked for sampleSecretKey123; re-encrypt so sign-in works under the test secret.
     */
    static void alignSeedPassword(UserRepository users, UserCredentialRepository credentials) throws Exception {
        User user = users.findByEmailAddressIgnoreCase(EMAIL).stream()
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("seed owner missing: " + EMAIL));
        UserCredential cred = credentials.findByUser(user)
                .orElseThrow(() -> new IllegalStateException("seed credential missing for " + EMAIL));
        cred.setPasswordHash(encrypt(PASSWORD));
        credentials.saveAndFlush(cred);
    }

    static String signIn(MockMvc mockMvc, ObjectMapper mapper) throws Exception {
        MvcResult signin = mockMvc.perform(post("/accounts/signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Host", HOST)
                        .content("""
                                {"emailAddress":"%s","password":"%s"}
                                """.formatted(EMAIL, PASSWORD)))
                .andExpect(status().isOk())
                .andReturn();
        var node = mapper.readTree(signin.getResponse().getContentAsString());
        String token = node.path("jwtToken").asText(null);
        if (token == null || token.isBlank()) {
            token = node.path("token").asText();
        }
        assertThat(token).isNotBlank();
        return token;
    }

    /** Mint S2S Channel JWT (client-side), same as Postman folder pre-request / {@code ChannelTokens}. */
    static String channelJwt() {
        return com.plantpulse.account.support.ChannelTokens.forAccount(1L, 1L);
    }

    private static String encrypt(String value) throws Exception {
        byte[] keyBytes = TEST_PASSWORD_SECRET.getBytes(StandardCharsets.UTF_8);
        SecretKeySpec secretKeySpec = new SecretKeySpec(keyBytes, 0, 16, "AES");
        Cipher cipher = Cipher.getInstance("AES");
        cipher.init(Cipher.ENCRYPT_MODE, secretKeySpec);
        byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(encrypted);
    }
}
