package com.plantpulse.account.event;

import com.plantpulse.account.model.Account;

/**
 * Spring application event published when an Account is deleted.
 * This event is published during the transaction, but listeners should use
 * @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT) to handle it
 * only after the transaction commits successfully.
 */
public class AccountDeletedEvent {
    private final Account account;
    
    public AccountDeletedEvent(Account account) {
        this.account = account;
    }
    
    public Account getAccount() {
        return account;
    }
}


