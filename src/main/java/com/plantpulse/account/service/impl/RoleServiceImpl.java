package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.CreateCustomRoleRequest;
import com.plantpulse.account.dto.PrivilegeResponse;
import com.plantpulse.account.dto.ReplaceRolePrivilegesRequest;
import com.plantpulse.account.dto.RoleResponse;
import com.plantpulse.account.dto.UpdateCustomRoleRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.PrivilegeRepository;
import com.plantpulse.account.repository.RolePrivilegeRepository;
import com.plantpulse.account.repository.RoleRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.util.LoggingUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RoleServiceImpl implements RoleService {

    private static final Logger logger = LoggerFactory.getLogger(RoleServiceImpl.class);
    private static final Set<String> RESERVED_CODES = Set.of("ACCOUNT_ADMIN", "ADMIN", "USER", "OWNER", "AGENT", "ORG_ADMIN");

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PrivilegeRepository privilegeRepository;

    @Autowired
    private RolePrivilegeRepository rolePrivilegeRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private MembershipRepository membershipRepository;

    @Autowired(required = false)
    private AuthorizationService authorizationService;

    @Override
    @Transactional
    public RoleEntity initializeDefaultRolesForAccount(Long accountId) {
        LoggingUtils.info(logger, "Initializing PlantPulse default roles for account: {}", accountId);

        Account account = accountRepository.findById(accountId)
            .orElseThrow(() -> new IllegalArgumentException("Account not found: " + accountId));

        List<Privilege> allPrivileges = privilegeRepository.findAll();

        RoleEntity accountAdminRole = createRoleEntity(account, Role.ACCOUNT_ADMIN.getCode(), Role.ACCOUNT_ADMIN.getDisplayName(),
            Role.ACCOUNT_ADMIN.getDescription(), RoleType.SYSTEM, null, 1);
        assignAllPrivileges(accountAdminRole, allPrivileges);

        RoleEntity adminRole = createRoleEntity(account, Role.ADMIN.getCode(), Role.ADMIN.getDisplayName(),
            Role.ADMIN.getDescription(), RoleType.SYSTEM, accountAdminRole, 2);
        assignManagementPrivileges(adminRole, allPrivileges);

        RoleEntity userRole = createRoleEntity(account, Role.USER.getCode(), Role.USER.getDisplayName(),
            Role.USER.getDescription(), RoleType.SYSTEM, adminRole, 3);
        assignBasicPrivileges(userRole, allPrivileges);

        reload(accountId);
        return accountAdminRole;
    }

    @Override
    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles(Long accountId) {
        return roleRepository.findByAccountIdAndIsActive(accountId, true).stream()
            .sorted((r1, r2) -> Integer.compare(r1.getHierarchyLevel(), r2.getHierarchyLevel()))
            .map(r -> toResponse(r, false))
            .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public RoleResponse getRole(Long accountId, Long roleId) {
        RoleEntity role = requireRole(accountId, roleId);
        return toResponse(role, true);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PrivilegeResponse> listPrivileges() {
        return privilegeRepository.findAllByOrderByCategoryAscCodeAsc().stream()
            .map(p -> PrivilegeResponse.builder()
                .id(p.getId())
                .code(p.getCode())
                .name(p.getName())
                .description(p.getDescription())
                .category(p.getCategory())
                .build())
            .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public RoleResponse createCustomRole(Long accountId, CreateCustomRoleRequest request) {
        Account account = accountRepository.findById(accountId)
            .orElseThrow(() -> new ApiException("error.account.notfound"));
        String code = normalizeCode(request.getCode());
        if (RESERVED_CODES.contains(code)) {
            throw new ApiException("error.role.reserved", code);
        }
        if (roleRepository.findByAccountIdAndCode(accountId, code).isPresent()) {
            throw new ApiException("error.role.duplicate", code);
        }
        RoleEntity role = createRoleEntity(account, code, request.getName().trim(),
            request.getDescription(), RoleType.CUSTOM, null, 50);
        if (request.getPrivilegeCodes() != null && !request.getPrivilegeCodes().isEmpty()) {
            assignPrivilegeCodes(role, request.getPrivilegeCodes());
        }
        reload(accountId);
        return toResponse(role, true);
    }

    @Override
    @Transactional
    public RoleResponse updateCustomRole(Long accountId, Long roleId, UpdateCustomRoleRequest request) {
        RoleEntity role = requireCustomRole(accountId, roleId);
        if (request.getName() != null && !request.getName().isBlank()) {
            role.setName(request.getName().trim());
        }
        if (request.getDescription() != null) {
            role.setDescription(request.getDescription());
        }
        if (request.getActive() != null) {
            role.setIsActive(request.getActive());
        }
        roleRepository.save(role);
        reload(accountId);
        return toResponse(role, true);
    }

    @Override
    @Transactional
    public RoleResponse replacePrivileges(Long accountId, Long roleId, ReplaceRolePrivilegesRequest request) {
        RoleEntity role = requireCustomRole(accountId, roleId);
        rolePrivilegeRepository.deleteByRoleId(roleId);
        if (request.getPrivilegeCodes() != null && !request.getPrivilegeCodes().isEmpty()) {
            assignPrivilegeCodes(role, request.getPrivilegeCodes());
        }
        reload(accountId);
        return toResponse(roleRepository.findById(roleId).orElse(role), true);
    }

    @Override
    @Transactional
    public void deactivateCustomRole(Long accountId, Long roleId) {
        RoleEntity role = requireCustomRole(accountId, roleId);
        long activeMembers = membershipRepository.countByRoleId(roleId);
        if (activeMembers > 0) {
            throw new ApiException("error.role.in_use", "Role has memberships");
        }
        role.setIsActive(false);
        roleRepository.save(role);
        reload(accountId);
    }

    private RoleEntity requireRole(Long accountId, Long roleId) {
        RoleEntity role = roleRepository.findById(roleId)
            .orElseThrow(() -> new ApiException("error.role.notfound"));
        if (role.getAccount() == null || !role.getAccount().getId().equals(accountId)) {
            throw new ApiException("error.role.notfound");
        }
        return role;
    }

    private RoleEntity requireCustomRole(Long accountId, Long roleId) {
        RoleEntity role = requireRole(accountId, roleId);
        if (role.getRoleType() != RoleType.CUSTOM) {
            throw new ApiException("error.role.system_readonly");
        }
        return role;
    }

    private String normalizeCode(String raw) {
        return raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_]+", "_");
    }

    private void assignPrivilegeCodes(RoleEntity role, List<String> codes) {
        Set<String> unique = new HashSet<>(codes);
        List<Privilege> privileges = privilegeRepository.findByCodeIn(unique);
        if (privileges.size() != unique.size()) {
            throw new ApiException("error.privilege.notfound");
        }
        for (Privilege privilege : privileges) {
            RolePrivilege rp = new RolePrivilege();
            rp.setRole(role);
            rp.setPrivilege(privilege);
            rolePrivilegeRepository.save(rp);
        }
    }

    private RoleResponse toResponse(RoleEntity role, boolean includePrivileges) {
        RoleResponse.RoleResponseBuilder b = RoleResponse.builder()
            .id(role.getId())
            .code(role.getCode())
            .name(role.getName())
            .description(role.getDescription())
            .roleType(role.getRoleType())
            .isCustom(role.getRoleType() == RoleType.CUSTOM)
            .hierarchyLevel(role.getHierarchyLevel());
        if (includePrivileges) {
            List<String> codes = rolePrivilegeRepository.findByRoleIdWithPrivilege(role.getId()).stream()
                .map(rp -> rp.getPrivilege().getCode())
                .sorted()
                .collect(Collectors.toList());
            b.privileges(codes);
        }
        return b.build();
    }

    private RoleEntity createRoleEntity(Account account, String code, String name, String description,
                                        RoleType roleType, RoleEntity baseRole, int hierarchyLevel) {
        RoleEntity role = new RoleEntity();
        role.setAccount(account);
        role.setCode(code);
        role.setName(name);
        role.setDescription(description);
        role.setRoleType(roleType);
        role.setBaseRole(baseRole);
        role.setHierarchyLevel(hierarchyLevel);
        role.setIsActive(true);
        return roleRepository.save(role);
    }

    private void assignAllPrivileges(RoleEntity role, List<Privilege> privileges) {
        for (Privilege privilege : privileges) {
            RolePrivilege rolePrivilege = new RolePrivilege();
            rolePrivilege.setRole(role);
            rolePrivilege.setPrivilege(privilege);
            rolePrivilegeRepository.save(rolePrivilege);
        }
    }

    private void assignManagementPrivileges(RoleEntity role, List<Privilege> privileges) {
        String[] allowedCodes = {
            "user.create", "user.read", "user.update", "user.invite", "user.activate", "user.suspend",
            "account.read",
            "role.read", "role.assign",
            "member.invite", "member.manage",
            "group.update", "group.status", "group.archive", "group.view",
            "device.provision", "device.view",
            "measurement.read", "measurement.export",
            "integration.view", "integration.manage",
            "data.read", "data.write", "data.export"
        };
        Set<String> allowed = Set.of(allowedCodes);
        for (Privilege privilege : privileges) {
            if (allowed.contains(privilege.getCode())) {
                RolePrivilege rolePrivilege = new RolePrivilege();
                rolePrivilege.setRole(role);
                rolePrivilege.setPrivilege(privilege);
                rolePrivilegeRepository.save(rolePrivilege);
            }
        }
    }

    private void assignBasicPrivileges(RoleEntity role, List<Privilege> privileges) {
        Set<String> allowed = Set.of(
            "user.read", "account.read", "role.read",
            "group.view", "device.view", "measurement.read", "integration.view", "data.read"
        );
        for (Privilege privilege : privileges) {
            if (allowed.contains(privilege.getCode())) {
                RolePrivilege rolePrivilege = new RolePrivilege();
                rolePrivilege.setRole(role);
                rolePrivilege.setPrivilege(privilege);
                rolePrivilegeRepository.save(rolePrivilege);
            }
        }
    }

    private void reload(Long accountId) {
        if (authorizationService != null) {
            try {
                authorizationService.reloadPolicies(accountId);
            } catch (Exception e) {
                LoggingUtils.error(logger, "Failed to reload Casbin policies for account {}: {}", accountId, e.getMessage(), e);
            }
        }
    }
}
