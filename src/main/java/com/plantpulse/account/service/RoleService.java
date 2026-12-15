package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateCustomRoleRequest;
import com.plantpulse.account.dto.PrivilegeResponse;
import com.plantpulse.account.dto.ReplaceRolePrivilegesRequest;
import com.plantpulse.account.dto.RoleResponse;
import com.plantpulse.account.dto.UpdateCustomRoleRequest;
import com.plantpulse.account.model.RoleEntity;

import java.util.List;

public interface RoleService {
    RoleEntity initializeDefaultRolesForAccount(Long accountId);

    List<RoleResponse> listRoles(Long accountId);

    RoleResponse getRole(Long accountId, Long roleId);

    List<PrivilegeResponse> listPrivileges();

    RoleResponse createCustomRole(Long accountId, CreateCustomRoleRequest request);

    RoleResponse updateCustomRole(Long accountId, Long roleId, UpdateCustomRoleRequest request);

    RoleResponse replacePrivileges(Long accountId, Long roleId, ReplaceRolePrivilegesRequest request);

    void deactivateCustomRole(Long accountId, Long roleId);
}
