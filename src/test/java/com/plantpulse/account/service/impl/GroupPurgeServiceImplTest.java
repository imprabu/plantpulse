package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.GroupPurgeResponse;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.repository.GroupPurgeRepository;
import com.plantpulse.account.repository.GroupRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class GroupPurgeServiceImplTest {

    @Mock private GroupRepository groupRepository;
    @Mock private DeviceRepository deviceRepository;
    @Mock private GroupPurgeRepository groupPurgeRepository;
    @Mock private EntityManager entityManager;
    @Mock private PlatformTransactionManager transactionManager;
    @Mock private Query query;

    private GroupPurgeServiceImpl service;
    private Account account;
    private OffsetDateTime cutoff;

    @BeforeEach
    void setUp() {
        service = new GroupPurgeServiceImpl(groupRepository, deviceRepository, groupPurgeRepository,
                entityManager, transactionManager, 30);
        account = new Account();
        account.setId(1L);
        cutoff = OffsetDateTime.now().minusDays(30);
        when(entityManager.createNativeQuery(anyString())).thenReturn(query);
        when(query.setParameter(anyString(), any())).thenReturn(query);
    }

    @Test
    void purgesExpiredSiteWithDevicesAndWritesTombstone() {
        Group group = archivedSite(100L, "PLANT-01", cutoff.minusDays(1));
        when(groupRepository.findByStatusAndArchivedAtBefore(GroupStatus.ARCHIVED, cutoff)).thenReturn(List.of(group));
        when(groupRepository.findById(100L)).thenReturn(Optional.of(group));
        when(deviceRepository.findByGroupId(100L)).thenReturn(List.of(device(1L, "UV-B", group), device(2L, "UV-A", group)));

        int purged = service.purgeExpired(cutoff);

        assertEquals(1, purged);
        verify(entityManager).createNativeQuery("DELETE FROM device_io_mappings WHERE device_id IN (:ids)");
        verify(entityManager).createNativeQuery("DELETE FROM devices WHERE id IN (:ids)");
        verify(entityManager).createNativeQuery("DELETE FROM membership_groups WHERE group_id = :id");
        verify(entityManager).createNativeQuery("DELETE FROM groups WHERE id = :id");
        ArgumentCaptor<GroupPurge> captor = ArgumentCaptor.forClass(GroupPurge.class);
        verify(groupPurgeRepository).save(captor.capture());
        assertEquals("PLANT-01", captor.getValue().getGroupCode());
        assertEquals(2, captor.getValue().getDeviceCount());
        assertEquals("UV-A,UV-B", captor.getValue().getDeviceCodes());
    }

    @Test
    void skipsSiteRestoredBeforePurgeRan() {
        Group stale = archivedSite(100L, "PLANT-01", cutoff.minusDays(1));
        Group restored = archivedSite(100L, "PLANT-01", null);
        restored.setStatus(GroupStatus.ACTIVE);
        when(groupRepository.findByStatusAndArchivedAtBefore(GroupStatus.ARCHIVED, cutoff)).thenReturn(List.of(stale));
        when(groupRepository.findById(100L)).thenReturn(Optional.of(restored));

        assertEquals(0, service.purgeExpired(cutoff));
        verify(groupPurgeRepository, never()).save(any());
    }

    @Test
    void oneFailingSiteDoesNotStopBatch() {
        Group bad = archivedSite(100L, "BAD", cutoff.minusDays(2));
        Group good = archivedSite(101L, "GOOD", cutoff.minusDays(2));
        when(groupRepository.findByStatusAndArchivedAtBefore(GroupStatus.ARCHIVED, cutoff)).thenReturn(List.of(bad, good));
        when(groupRepository.findById(100L)).thenThrow(new RuntimeException("boom"));
        when(groupRepository.findById(101L)).thenReturn(Optional.of(good));
        when(deviceRepository.findByGroupId(101L)).thenReturn(List.of());

        assertEquals(1, service.purgeExpired(cutoff));
        verify(groupPurgeRepository, times(1)).save(any());
    }

    @Test
    void listPurgesSplitsDeviceCodes() {
        GroupPurge p = new GroupPurge();
        p.setAccountId(1L);
        p.setGroupId(100L);
        p.setGroupCode("PLANT-01");
        p.setDeviceCount(2);
        p.setDeviceCodes("UV-A,UV-B");
        p.setPurgedAt(OffsetDateTime.now());
        when(groupPurgeRepository.findByAccountIdAndPurgedAtAfterOrderByPurgedAtAsc(eq(1L), any())).thenReturn(List.of(p));

        List<GroupPurgeResponse> result = service.listPurges(1L, null);

        assertEquals(List.of("UV-A", "UV-B"), result.get(0).getDeviceCodes());
    }

    private Group archivedSite(Long id, String code, OffsetDateTime archivedAt) {
        Group group = new Group();
        group.setId(id);
        group.setAccount(account);
        group.setCode(code);
        group.setStatus(GroupStatus.ARCHIVED);
        group.setArchivedAt(archivedAt);
        return group;
    }

    private Device device(Long id, String code, Group group) {
        Device d = new Device();
        d.setId(id);
        d.setDeviceCode(code);
        d.setGroup(group);
        d.setAccount(account);
        return d;
    }
}
