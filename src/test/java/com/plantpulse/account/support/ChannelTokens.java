package com.plantpulse.account.support;

import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

/** Mints Channel S2S JWTs signed with the default v1 key from application.properties. */
public final class ChannelTokens {

    public static final String KEY_V1 = "zcPXq33YkT6zxK950bMR+I5bmEEJ/YZ/IFeR/ogeVVM=";

    private ChannelTokens() {
    }

    public static String forAccount(Long accountId) {
        return forAccount(accountId, null);
    }

    public static String forAccount(Long accountId, Long userId) {
        JwtBuilder builder = Jwts.builder()
                .claim("key_version", "v1")
                .issuedAt(new Date())
                .expiration(Date.from(Instant.now().plus(5, ChronoUnit.MINUTES)));
        if (accountId != null) {
            builder.claim("account_id", accountId.toString());
        }
        if (userId != null) {
            builder.claim("user_id", userId.toString());
        }
        return builder.signWith(Keys.hmacShaKeyFor(KEY_V1.getBytes(StandardCharsets.UTF_8))).compact();
    }

    public static String bearer(Long accountId) {
        return "Bearer " + forAccount(accountId);
    }
}
