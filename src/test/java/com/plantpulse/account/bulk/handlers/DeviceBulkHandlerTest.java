package com.plantpulse.account.bulk.handlers;

import com.plantpulse.account.bulk.AuthorizedTargets;
import com.plantpulse.account.bulk.BulkContext;
import com.plantpulse.account.bulk.BulkItemResult;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.Device;
import com.plantpulse.account.model.DeviceStatus;
import com.plantpulse.account.model.Group;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.DeviceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DeviceBulkHandlerTest {

    @Mock private DeviceRepository deviceRepository;
    @Mock private DeviceService deviceService;
    @Mock private AuthorizationService authorizationService;

    private DeviceBulkHandler handler;
    private final BulkContext ctx = new BulkContext(1L, 7L);
    private Account account;
    private Group group;

    @BeforeEach
    void setUp() {
        handler = new DeviceBulkHandler(deviceRepository, deviceService, authorizationService);
        account = new Account();
        account.setId(1L);
        group = new Group();
        group.setId(100L);
        group.setCode("PLANT-01");
        group.setAccount(account);
    }

    @Test
    void authorizeSplitsUnknownAndOutOfScope() {
        when(deviceRepository.findByAccountIdAndIdIn(eq(1L), anyCollection()))
                .thenReturn(List.of(device(10L, "A", DeviceStatus.ACTIVE), device(11L, "B", DeviceStatus.ACTIVE)));
        when(authorizationService.hasGroupAccess(7L, 1L, "100", "PLANT-01")).thenReturn(true, false);

        AuthorizedTargets t = handler.authorize(ctx, List.of(10L, 11L, 12L));

        assertEquals(List.of(10L), t.allowed());
        assertEquals("A", t.labels().get(10L));
        assertEquals(List.of(11L, 12L), t.denied().stream().map(BulkItemResult::getId).toList());
    }

    @Test
    void archiveSkipsAlreadyArchived() {
        when(deviceRepository.findByIdAndAccountId(10L, 1L))
                .thenReturn(Optional.of(device(10L, "A", DeviceStatus.ACTIVE)));
        DeviceResponse archived = new DeviceResponse();
        archived.setDeviceCode("A");
        when(deviceService.archive(1L, 7L, 10L)).thenReturn(archived);

        BulkItemResult ok = handler.apply(ctx, DeviceBulkHandler.ARCHIVE, 10L, null, Map.of());
        assertEquals(BulkItemResult.Status.SUCCEEDED, ok.getStatus());

        when(deviceRepository.findByIdAndAccountId(11L, 1L))
                .thenReturn(Optional.of(device(11L, "B", DeviceStatus.ARCHIVED)));
        BulkItemResult skipped = handler.apply(ctx, DeviceBulkHandler.ARCHIVE, 11L, null, Map.of());
        assertEquals(BulkItemResult.Status.SKIPPED, skipped.getStatus());
        verify(deviceService, never()).archive(1L, 7L, 11L);
    }

    @Test
    void modifyAppliesModelSerialParent() {
        when(deviceRepository.findByIdAndAccountId(10L, 1L))
                .thenReturn(Optional.of(device(10L, "A", DeviceStatus.ACTIVE)));

        handler.apply(ctx, DeviceBulkHandler.MODIFY, 10L, null,
                Map.of("model", "M1", "serial", "S1", "parentDeviceId", 99));

        ArgumentCaptor<UpdateDeviceRequest> req = ArgumentCaptor.forClass(UpdateDeviceRequest.class);
        verify(deviceService).update(eq(1L), eq(7L), eq(10L), req.capture());
        assertEquals("M1", req.getValue().getModel());
        assertEquals("S1", req.getValue().getSerial());
        assertEquals(99L, req.getValue().getParentDeviceId());
    }

    @Test
    void modifyRejectsArchivedDevices() {
        when(deviceRepository.findByIdAndAccountId(11L, 1L))
                .thenReturn(Optional.of(device(11L, "B", DeviceStatus.ARCHIVED)));
        assertThrows(ApiException.class,
                () -> handler.apply(ctx, DeviceBulkHandler.MODIFY, 11L, null, Map.of("model", "x")));
    }

    @Test
    void validatePayloadRejectsUnknownModifyFields() {
        assertThrows(ApiException.class,
                () -> handler.validatePayload(ctx, DeviceBulkHandler.MODIFY, Map.of("deviceCode", "x")));
    }

    private Device device(Long id, String code, DeviceStatus status) {
        Device d = new Device();
        d.setId(id);
        d.setAccount(account);
        d.setGroup(group);
        d.setDeviceCode(code);
        d.setStatus(status);
        return d;
    }
}
