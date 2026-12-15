package com.plantpulse.account.support;

import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.Membership;
import com.plantpulse.account.model.MembershipStatus;
import com.plantpulse.account.model.RoleEntity;
import com.plantpulse.account.model.GroupScopeMode;
import com.plantpulse.account.model.User;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.service.RoleService;

public final class TestMemberships {

    private TestMemberships() {
    }

    /** Seeds the account's default roles and grants the user an active ACCOUNT_ADMIN membership. */
    public static Membership grantAccountAdmin(RoleService roleService, MembershipRepository membershipRepository,
                                               Account account, User user) {
        RoleEntity accountAdmin = roleService.initializeDefaultRolesForAccount(account.getId());
        Membership membership = new Membership();
        membership.setAccount(account);
        membership.setUser(user);
        membership.setRole(accountAdmin);
        membership.setGroupScopeMode(GroupScopeMode.ALL_GROUPS);
        membership.setStatus(MembershipStatus.ACTIVE);
        return membershipRepository.save(membership);
    }
}
