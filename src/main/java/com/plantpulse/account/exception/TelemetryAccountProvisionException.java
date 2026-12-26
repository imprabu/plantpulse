package com.plantpulse.account.exception;

/**
 * Signup persisted the PlantPulse account but ingest provisioning failed.
 */
public class TelemetryAccountProvisionException extends ApiException {
    public TelemetryAccountProvisionException() {
        super("error.signup.ingest.failed");
    }
}
