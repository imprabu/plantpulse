package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.MembershipGroupRepository;
import com.plantpulse.account.repository.GroupRepository;
import com.plantpulse.account.support.Names;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GroupServiceImplTest {

    @Mock private GroupRepository groupRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private MembershipRepository membershipRepository;
    @Mock private MembershipGroupRepository membershipGroupRepository;
    @Mock private DeviceRepository deviceRepository;

    private GroupServiceImpl groupService;
    private Account account;
    private Group group;

    @BeforeEach
    void setUp() {
        groupService = new GroupServiceImpl(groupRepository, accountRepository, membershipRepository,
                membershipGroupRepository, deviceRepository, 30);
        account = new Account();
        account.setId(1L);
        group = new Group();
        group.setId(100L);
        group.setAccount(account);
        group.setCode("PLANT-01");
        group.setName("Plant 1");
        group.setStatus(GroupStatus.ACTIVE);
    }

    @Test
    void archiveCascadesToActiveDevices() {
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));
        when(groupRepository.save(any(Group.class))).thenAnswer(inv -> inv.getArgument(0));
        when(deviceRepository.archiveActiveByGroup(eq(100L), any(OffsetDateTime.class))).thenReturn(3);
        when(deviceRepository.countByGroupIdAndArchivedWithGroupTrue(100L)).thenReturn(3L);

        GroupResponse response = groupService.archive(1L, 100L);

        assertEquals("ARCHIVED", response.getStatus());
        assertNotNull(group.getArchivedAt());
        assertEquals(3, response.getAffectedDeviceCount());
        assertEquals(3L, response.getArchivedDeviceCount());
        assertEquals(group.getArchivedAt().plusDays(30), response.getPurgeAt());
    }

    @Test
    void changeStatusLeavesArchiveLifecycleAndDevicesAlone() {
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));
        when(groupRepository.save(any(Group.class))).thenAnswer(inv -> inv.getArgument(0));

        GroupResponse response = groupService.changeStatus(1L, 100L, GroupOperationalStatus.INACTIVE);

        assertEquals("INACTIVE", response.getOperationalStatus());
        assertEquals("ACTIVE", response.getStatus());
        verify(deviceRepository, never()).archiveActiveByGroup(anyLong(), any());
    }

    @Test
    void changeStatusRejectsArchivedSites() {
        group.setStatus(GroupStatus.ARCHIVED);
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));

        com.plantpulse.account.exception.ApiException e = assertThrows(
                com.plantpulse.account.exception.ApiException.class,
                () -> groupService.changeStatus(1L, 100L, GroupOperationalStatus.INACTIVE));
        assertEquals(Names.ERR_ARCHIVED, e.getMessageKey());
        verify(groupRepository, never()).save(any());
    }

    @Test
    void archivedSiteKeepsItsOperationalStatus() {
        group.setOperationalStatus(GroupOperationalStatus.INACTIVE);
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));
        when(groupRepository.save(any(Group.class))).thenAnswer(inv -> inv.getArgument(0));

        GroupResponse response = groupService.archive(1L, 100L);

        assertEquals("ARCHIVED", response.getStatus());
        assertEquals("INACTIVE", response.getOperationalStatus());
    }

    @Test
    void archiveIsIdempotent() {
        OffsetDateTime archivedAt = OffsetDateTime.now().minusDays(5);
        group.setStatus(GroupStatus.ARCHIVED);
        group.setArchivedAt(archivedAt);
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));

        GroupResponse response = groupService.archive(1L, 100L);

        assertEquals(0, response.getAffectedDeviceCount());
        assertEquals(archivedAt, group.getArchivedAt());
        verify(deviceRepository, never()).archiveActiveByGroup(any(), any());
        verify(groupRepository, never()).save(any());
    }

    @Test
    void restoreBringsBackOnlyDevicesArchivedWithGroup() {
        group.setStatus(GroupStatus.ARCHIVED);
        group.setArchivedAt(OffsetDateTime.now().minusDays(2));
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));
        when(groupRepository.save(any(Group.class))).thenAnswer(inv -> inv.getArgument(0));
        when(deviceRepository.restoreArchivedWithGroup(eq(100L), any(OffsetDateTime.class))).thenReturn(2);

        GroupResponse response = groupService.restore(1L, 100L);

        assertEquals("ACTIVE", response.getStatus());
        assertNull(group.getArchivedAt());
        assertNull(response.getPurgeAt());
        assertNull(response.getArchivedDeviceCount());
        assertEquals(2, response.getAffectedDeviceCount());
        verify(deviceRepository, never()).archiveActiveByGroup(any(), any());
    }

    @Test
    void restoreOfActiveSiteIsNoop() {
        when(groupRepository.findByIdAndAccountId(100L, 1L)).thenReturn(Optional.of(group));

        GroupResponse response = groupService.restore(1L, 100L);

        assertEquals(0, response.getAffectedDeviceCount());
        verify(deviceRepository, never()).restoreArchivedWithGroup(any(), any());
    }

    @Test
    void listFiltersByStatusAndScope() {
        Group other = new Group();
        other.setId(101L);
        other.setAccount(account);
        other.setCode("PLANT-02");
        other.setStatus(GroupStatus.ARCHIVED);
        other.setArchivedAt(OffsetDateTime.now());
        RoleEntity role = new RoleEntity();
        role.setCode("ADMIN");
        Membership membership = new Membership();
        membership.setId(7L);
        membership.setRole(role);
        membership.setGroupScopeMode(GroupScopeMode.SELECTED);
        MembershipGroup ms = new MembershipGroup();
        ms.setGroup(other);
        when(groupRepository.findByAccountIdAndStatusOrderByCodeAsc(1L, GroupStatus.ARCHIVED)).thenReturn(List.of(other));
        when(groupRepository.findByAccountIdOrderByCodeAsc(1L)).thenReturn(List.of(group, other));
        when(membershipRepository.findByUserIdAndAccountId(10L, 1L)).thenReturn(Optional.of(membership));
        when(membershipGroupRepository.findByMembershipIdWithGroup(7L)).thenReturn(List.of(ms));

        List<GroupResponse> archived = groupService.list(1L, 10L, GroupStatus.ARCHIVED);
        List<GroupResponse> all = groupService.list(1L, 10L, null);

        assertEquals(List.of("PLANT-02"), archived.stream().map(GroupResponse::getCode).toList());
        assertEquals(List.of("PLANT-02"), all.stream().map(GroupResponse::getCode).toList());
    }

    @Test
    @SuppressWarnings("unchecked")
    void pageReturnsTotalsAndDeviceCounts() {
        RoleEntity role = new RoleEntity();
        role.setCode("ACCOUNT_ADMIN");
        Membership membership = new Membership();
        membership.setId(7L);
        membership.setRole(role);
        when(membershipRepository.findByUserIdAndAccountId(10L, 1L)).thenReturn(Optional.of(membership));
        when(groupRepository.findAll(any(org.springframework.data.jpa.domain.Specification.class),
                any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(group),
                        org.springframework.data.domain.PageRequest.of(0, 1), 21));
        when(deviceRepository.countActiveByGroupIds(List.of(100L))).thenReturn(List.<Object[]>of(new Object[]{100L, 2L}));

        var page = groupService.page(1L, 10L, GroupStatus.ACTIVE, null, "plant", 0, 500, "name,desc");

        assertEquals(21, page.getTotalElements());
        assertEquals(21, page.getTotalPages());
        org.mockito.ArgumentCaptor<org.springframework.data.domain.Pageable> req =
                org.mockito.ArgumentCaptor.forClass(org.springframework.data.domain.Pageable.class);
        verify(groupRepository).findAll(any(org.springframework.data.jpa.domain.Specification.class), req.capture());
        assertEquals(100, req.getValue().getPageSize());
        assertEquals("name: DESC,code: ASC", req.getValue().getSort().toString());
        assertEquals(2L, page.getItems().get(0).getDeviceCount());
        verifyNoInteractions(membershipGroupRepository);
    }

    @Test
    void pageIsEmptyForSelectedScopeWithoutSites() {
        RoleEntity role = new RoleEntity();
        role.setCode("USER");
        Membership membership = new Membership();
        membership.setId(7L);
        membership.setRole(role);
        membership.setGroupScopeMode(GroupScopeMode.SELECTED);
        when(membershipRepository.findByUserIdAndAccountId(10L, 1L)).thenReturn(Optional.of(membership));
        when(membershipGroupRepository.findByMembershipIdWithGroup(7L)).thenReturn(List.of());

        var page = groupService.page(1L, 10L, null, null, null, 0, 20, null);

        assertEquals(0, page.getTotalElements());
        assertTrue(page.getItems().isEmpty());
    }

    @Test
    void parseSortAllowsKnownFieldsOnly() {
        assertEquals("name: DESC,code: ASC", GroupServiceImpl.parseSort("name,desc").toString());
        assertEquals("code: ASC", GroupServiceImpl.parseSort(null).toString());
        com.plantpulse.account.exception.ApiException e = assertThrows(
                com.plantpulse.account.exception.ApiException.class, () -> GroupServiceImpl.parseSort("password"));
        assertEquals(Names.ERR_SORT_INVALID, e.getMessageKey());
    }
}
