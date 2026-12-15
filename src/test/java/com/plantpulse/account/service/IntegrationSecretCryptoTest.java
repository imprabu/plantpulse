package com.plantpulse.account.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class IntegrationSecretCryptoTest {

    @Test
    void encryptDecryptRoundTrip() {
        IntegrationSecretCrypto crypto = new IntegrationSecretCrypto("unit-test-master-key");
        String encrypted = crypto.encrypt("odams-token-value");
        assertNotEquals("odams-token-value", encrypted);
        assertEquals("odams-token-value", crypto.decrypt(encrypted));
    }
}
