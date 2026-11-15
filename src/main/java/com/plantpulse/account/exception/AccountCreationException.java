package com.plantpulse.account.exception;

public class AccountCreationException extends SignupException {
    public AccountCreationException() {
        super("error.signup.failed");
    }
}
