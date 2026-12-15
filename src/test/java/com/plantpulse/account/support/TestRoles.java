package com.plantpulse.account.support;

import com.plantpulse.account.model.Role;
import com.plantpulse.account.model.RoleEntity;

public final class TestRoles {

    private TestRoles() {
    }

    public static RoleEntity entity(Role role) {
        RoleEntity entity = new RoleEntity();
        entity.setId((long) (role.ordinal() + 1));
        entity.setCode(role.getCode());
        entity.setName(role.getDisplayName());
        entity.setDescription(role.getDescription());
        return entity;
    }
}
