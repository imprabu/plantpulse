package com.plantpulse.account.service.impl;

import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.dto.CreateDeviceRequest;
import com.plantpulse.account.dto.DeviceIoMappingDto;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.*;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.CustomFieldService;
import com.plantpulse.account.service.GroupService;
import com.plantpulse.account.support.Names;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DeviceServiceImplTest {

    @Mock private DeviceRepository deviceRepository;
    @Mock private DeviceIoMappingRepository deviceIoMappingRepository;
    @Mock private DeviceTypeIoTemplateRepository deviceTypeIoTemplateRepository;
    @Mock private GroupRepository groupRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private MembershipRepository membershipRepository;
    @Mock private MembershipGroupRepository membershipGroupRepository;
    @Mock private AuthorizationService authorizationService;
    @Mock private CustomFieldService deviceCustomFieldService;
    @Mock private GroupService groupService;
    @Mock private BundleRegistry bundleRegistry;

    @InjectMocks
    private DeviceServiceImpl deviceService;

    private Account account;
    private Group group;
    private Long groupId;
    private Membership membership;

    @BeforeEach
    void setUp() {
        account = new Account();
        account.setId(1L);
        groupId = 100L;
        group = new Group();
        group.setId(groupId);
        group.setCode("PLANT-01");
        group.setAccount(account);
        group.setStatus(GroupStatus.ACTIVE);
        membership = new Membership();
        membership.setId(50L);
        membership.setAccount(account);
        membership.setGroupScopeMode(GroupScopeMode.ALL_GROUPS);
        RoleEntity role = new RoleEntity();
        role.setCode(Role.ACCOUNT_ADMIN.getCode());
        membership.setRole(role);
    }

    @Test
    void createSeedsIoMappingsFromTemplate() {
        CreateDeviceRequest request = new CreateDeviceRequest();
        request.setDeviceCode("UV500-01");
        request.setDeviceType(DeviceType.HORIBA_STP);

        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        when(deviceRepository.existsByGroupIdAndDeviceCodeAndStatus(groupId, "UV500-01", DeviceStatus.ACTIVE))
                .thenReturn(false);
        when(accountRepository.findById(1L)).thenReturn(Optional.of(account));
        when(bundleRegistry.find(any())).thenReturn(Optional.empty());
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> {
            Device d = inv.getArgument(0);
            if (d.getId() == null) {
                d.setId(200L);
            }
            return d;
        });

        DeviceTypeIoTemplate template = new DeviceTypeIoTemplate();
        template.setId(1L);
        template.setDeviceType(DeviceType.HORIBA_STP);
        template.setDeviceMetricParameter("COD");
        template.setInternalKey("cod");
        template.setIngestColumn("cod");
        template.setUnit("mg/L");
        template.setDataType("float");
        template.setSortOrder(1);
        when(deviceTypeIoTemplateRepository.findByDeviceTypeOrderBySortOrderAsc(DeviceType.HORIBA_STP))
                .thenReturn(List.of(template));

        DeviceResponse response = deviceService.create(1L, 10L, groupId, request);

        assertEquals("UV500-01", response.getDeviceCode());
        assertEquals(DeviceType.HORIBA_STP, response.getDeviceType());
        assertEquals(DeviceStatus.ACTIVE.name(), response.getStatus());
        ArgumentCaptor<DeviceIoMapping> mappingCaptor = ArgumentCaptor.forClass(DeviceIoMapping.class);
        verify(deviceIoMappingRepository).save(mappingCaptor.capture());
        assertEquals("cod", mappingCaptor.getValue().getInternalKey());
    }

    @Test
    void createRejectsDuplicateActiveCode() {
        CreateDeviceRequest request = new CreateDeviceRequest();
        request.setDeviceCode("UV500-01");
        request.setDeviceType(DeviceType.HORIBA_STP);
        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        when(deviceRepository.existsByGroupIdAndDeviceCodeAndStatus(groupId, "UV500-01", DeviceStatus.ACTIVE))
                .thenReturn(true);

        ApiException ex = assertThrows(ApiException.class, () -> deviceService.create(1L, 10L, groupId, request));
        assertEquals("error.device.duplicate", ex.getMessageKey());
        verify(deviceRepository, never()).save(any());
    }

    @Test
    void createAllowedAfterArchivedSameCode() {
        CreateDeviceRequest request = new CreateDeviceRequest();
        request.setDeviceCode("UV500-01");
        request.setDeviceType(DeviceType.HORIBA_STP);
        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        when(deviceRepository.existsByGroupIdAndDeviceCodeAndStatus(groupId, "UV500-01", DeviceStatus.ACTIVE))
                .thenReturn(false);
        when(accountRepository.findById(1L)).thenReturn(Optional.of(account));
        when(bundleRegistry.find(any())).thenReturn(Optional.empty());
        when(deviceTypeIoTemplateRepository.findByDeviceTypeOrderBySortOrderAsc(any())).thenReturn(List.of());
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> {
            Device d = inv.getArgument(0);
            d.setId(201L);
            return d;
        });

        DeviceResponse response = deviceService.create(1L, 10L, groupId, request);
        assertEquals("UV500-01", response.getDeviceCode());
        assertEquals(DeviceStatus.ACTIVE.name(), response.getStatus());
    }

    @Test
    void pageFiltersByQueryAndMembership() {
        when(membershipRepository.findByUserIdAndAccountId(10L, 1L)).thenReturn(Optional.of(membership));
        Device device = activeDevice(200L, "UV500-01");
        when(deviceRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(device)));

        PageResponse<DeviceResponse> page = deviceService.page(
                1L, 10L, DeviceStatus.ACTIVE, null, null, null, "uv500", 0, 20, null);

        assertEquals(1, page.getItems().size());
        assertEquals("UV500-01", page.getItems().get(0).getDeviceCode());
        assertEquals(1, page.getTotalElements());
    }

    @Test
    void replaceIoMappingsRejectsDuplicateInternalKey() {
        Long deviceId = 300L;
        Device device = activeDevice(deviceId, "UV500-01");

        when(deviceRepository.findByIdAndAccountId(deviceId, 1L)).thenReturn(Optional.of(device));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);

        List<DeviceIoMappingDto> mappings = List.of(
                DeviceIoMappingDto.builder().deviceMetricParameter("COD").internalKey("cod").ingestColumn("cod").build(),
                DeviceIoMappingDto.builder().deviceMetricParameter("BOD").internalKey("cod").ingestColumn("bod").build()
        );

        ApiException ex = assertThrows(ApiException.class,
                () -> deviceService.replaceIoMappings(1L, 10L, deviceId, mappings));
        assertEquals("error.device.io.duplicate_key", ex.getMessageKey());
        verify(deviceIoMappingRepository, never()).deleteByDeviceId(any());
    }

    @Test
    void getByCodeReturnsDevice() {
        Device device = activeDevice(301L, "UV500-01");
        when(deviceRepository.findByAccountIdAndDeviceCodeWithGroup(1L, "UV500-01")).thenReturn(List.of(device));

        DeviceResponse response = deviceService.getByCode(1L, "UV500-01");
        assertEquals("UV500-01", response.getDeviceCode());
        assertEquals("PLANT-01", response.getGroupCode());
    }

    @Test
    void createUnderArchivedGroupIsRejected() {
        group.setStatus(GroupStatus.ARCHIVED);
        CreateDeviceRequest request = new CreateDeviceRequest();
        request.setDeviceCode("UV500-02");
        request.setDeviceType(DeviceType.HORIBA_STP);
        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);

        ApiException ex = assertThrows(ApiException.class, () -> deviceService.create(1L, 10L, groupId, request));
        assertEquals(Names.ERR_ARCHIVED, ex.getMessageKey());
        verify(deviceRepository, never()).save(any());
    }

    @Test
    void archiveSetsArchivedWithGroupFalse() {
        Device device = activeDevice(400L, "UV500-09");
        when(deviceRepository.findByIdAndAccountId(device.getId(), 1L)).thenReturn(Optional.of(device));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> inv.getArgument(0));

        DeviceResponse response = deviceService.archive(1L, 10L, device.getId());

        assertEquals(DeviceStatus.ARCHIVED.name(), response.getStatus());
        assertFalse(device.isArchivedWithGroup());
        assertNotNull(device.getArchivedAt());
    }

    @Test
    void restoreWithActiveGroup() {
        Device device = archivedDevice(false);
        when(deviceRepository.findByIdAndAccountId(device.getId(), 1L)).thenReturn(Optional.of(device));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> inv.getArgument(0));

        DeviceResponse response = deviceService.restore(1L, 10L, device.getId());

        assertEquals(DeviceStatus.ACTIVE.name(), response.getStatus());
        assertEquals(Boolean.FALSE, response.getParentGroupRestored());
        verify(groupService, never()).restore(any(), any());
    }

    @Test
    void restoreWithArchivedGroupCascades() {
        group.setStatus(GroupStatus.ARCHIVED);
        Device device = archivedDevice(true);
        when(deviceRepository.findByIdAndAccountId(device.getId(), 1L)).thenReturn(Optional.of(device));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        GroupResponse groupRestored = new GroupResponse();
        groupRestored.setAffectedDeviceCount(3);
        when(groupService.restore(1L, groupId)).thenReturn(groupRestored);
        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> inv.getArgument(0));

        DeviceResponse response = deviceService.restore(1L, 10L, device.getId());

        assertEquals(DeviceStatus.ACTIVE.name(), response.getStatus());
        assertTrue(response.getParentGroupRestored());
        assertEquals(3, response.getAffectedDeviceCount());
        verify(groupService).restore(1L, groupId);
        assertFalse(device.isArchivedWithGroup());
    }

    @Test
    void patchStatusRestoreAlsoCascades() {
        group.setStatus(GroupStatus.ARCHIVED);
        Device device = archivedDevice(true);
        when(deviceRepository.findByIdAndAccountId(device.getId(), 1L)).thenReturn(Optional.of(device));
        when(authorizationService.hasGroupAccess(10L, 1L, groupId.toString(), "PLANT-01")).thenReturn(true);
        GroupResponse groupRestored = new GroupResponse();
        groupRestored.setAffectedDeviceCount(1);
        when(groupService.restore(1L, groupId)).thenReturn(groupRestored);
        when(groupRepository.findByIdAndAccountId(groupId, 1L)).thenReturn(Optional.of(group));
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> inv.getArgument(0));
        UpdateDeviceRequest request = new UpdateDeviceRequest();
        request.setStatus("ACTIVE");

        DeviceResponse response = deviceService.update(1L, 10L, device.getId(), request);

        assertTrue(response.getParentGroupRestored());
        verify(groupService).restore(1L, groupId);
    }

    private Device activeDevice(Long id, String code) {
        Device device = new Device();
        device.setId(id);
        device.setAccount(account);
        device.setGroup(group);
        device.setDeviceCode(code);
        device.setDeviceType(DeviceType.HORIBA_STP);
        device.setStatus(DeviceStatus.ACTIVE);
        return device;
    }

    private Device archivedDevice(boolean withGroup) {
        Device device = new Device();
        device.setId(400L);
        device.setAccount(account);
        device.setGroup(group);
        device.setDeviceCode("UV500-09");
        device.setDeviceType(DeviceType.HORIBA_STP);
        device.setStatus(DeviceStatus.ARCHIVED);
        device.setArchivedAt(java.time.OffsetDateTime.now().minusDays(1));
        device.setArchivedWithGroup(withGroup);
        return device;
    }
}
