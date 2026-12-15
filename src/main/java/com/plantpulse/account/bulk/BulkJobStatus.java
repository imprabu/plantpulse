package com.plantpulse.account.bulk;

public enum BulkJobStatus {
    QUEUED, RUNNING, SUCCEEDED, PARTIAL, FAILED;

    public boolean isTerminal() {
        return this == SUCCEEDED || this == PARTIAL || this == FAILED;
    }
}
