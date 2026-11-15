package com.plantpulse.account.controller;

import com.plantpulse.account.annotation.RateLimit;
import com.plantpulse.account.dto.SignupRequest;
import com.plantpulse.account.dto.SignupResponse;
import com.plantpulse.account.service.SignupService;
import jakarta.validation.Valid;
import java.util.Locale;
import org.springframework.context.MessageSource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/accounts")
@Tag(name = "Authentication", description = "User authentication endpoints including signup, signin, and account activation")
public class SignupController {

    private final SignupService signupService;
    private final MessageSource messageSource;

    public SignupController(SignupService signupService, MessageSource messageSource) {
        this.signupService = signupService;
        this.messageSource = messageSource;
    }

    @PostMapping(value = "/signup", consumes = org.springframework.http.MediaType.APPLICATION_JSON_VALUE, produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @RateLimit(keyPrefix = "signup")
    @Operation(
        summary = "Signup new organization and account",
        description = "Creates Organization, Account with specified product, initial User and OWNER membership. Returns the domain that can be used for signin.",
        requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(
            required = true,
            content = @io.swagger.v3.oas.annotations.media.Content(
                mediaType = "application/json",
                examples = @io.swagger.v3.oas.annotations.media.ExampleObject(
                    name = "SignupRequest",
                    value = "{\n  \"companyName\": \"Acme Corp\",\n  \"emailAddress\": \"owner@acme.com\",\n  \"industryType\": \"Software\",\n  \"firstName\": \"Alice\",\n  \"lastName\": \"Smith\",\n  \"productCode\": \"CHAT\",\n  \"region\": \"us-east-1\"\n}"
                )
            )
        ),
        responses = {
            @io.swagger.v3.oas.annotations.responses.ApiResponse(
                responseCode = "200",
                description = "Signup success",
                content = @io.swagger.v3.oas.annotations.media.Content(
                    mediaType = "application/json",
                    schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = com.plantpulse.account.dto.SignupResponse.class),
                    examples = @io.swagger.v3.oas.annotations.media.ExampleObject(
                        name = "SignupResponse",
                        value = "{\n  \"message\": \"Signup successful\",\n  \"domain\": \"acmecorp\"\n}"
                    )
                )
            ),
            @io.swagger.v3.oas.annotations.responses.ApiResponse(
                responseCode = "400",
                description = "Bad request",
                content = @io.swagger.v3.oas.annotations.media.Content(
                    mediaType = "application/json",
                    schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = com.plantpulse.account.dto.ErrorResponse.class)
                )
            ),
            @io.swagger.v3.oas.annotations.responses.ApiResponse(
                responseCode = "500",
                description = "Internal server error",
                content = @io.swagger.v3.oas.annotations.media.Content(
                    mediaType = "application/json",
                    schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = com.plantpulse.account.dto.ErrorResponse.class)
                )
            )
        }
    )
    public ResponseEntity<SignupResponse> signup(@Valid @RequestBody SignupRequest request,
                                         @RequestHeader(name = "Accept-Language", required = false) Locale locale) {
        String domain = signupService.signup(request);
        String message = messageSource.getMessage("signup.success", null,
            locale == null ? Locale.ENGLISH : locale);
        return ResponseEntity.ok(new SignupResponse(message, domain));
    }
}
