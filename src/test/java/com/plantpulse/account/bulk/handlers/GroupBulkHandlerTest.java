package com.plantpulse.account.bulk.handlers;

import com.plantpulse.account.bulk.AuthorizedTargets;
import com.plantpulse.account.bulk.BulkContext;
import com.plantpulse.account.bulk.BulkItemResult;
import com.plantpulse.account.dto.GroupKindResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.UpdateGroupRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.Group;
import com.plantpulse.account.model.GroupOperationalStatus;
import com.plantpulse.account.model.GroupStatus;
import com.plantpulse.account.repository.GroupRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.GroupKindService;
import com.plantpulse.account.service.GroupService;
import com.plantpulse.account.support.Names;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GroupBulkHandlerTest {

    @Mock private GroupRepository groupRepository;
    @Mock private GroupService groupService;
    @Mock private GroupKindService groupKindService;
    @Mock private AuthorizationService authorizationService;

    private GroupBulkHandler handler;
    private final BulkContext ctx = new BulkContext(1L, 7L);

    @BeforeEach
    void setUp() {
        handler = new GroupBulkHandler(groupRepository, groupService, groupKindService, authorizationService);
    }

    @Test
    void authorizeSplitsUnknownAndOutOfScopeSites() {
        when(groupRepository.findByAccountIdAndIdIn(eq(1L), anyCollection()))
                .thenReturn(List.of(group(10L, "A", GroupStatus.ACTIVE), group(11L, "B", GroupStatus.ACTIVE)));
        when(authorizationService.hasGroupAccess(7L, 1L, "10", null)).thenReturn(true);
        when(authorizationService.hasGroupAccess(7L, 1L, "11", null)).thenReturn(false);

        AuthorizedTargets t = handler.authorize(ctx, List.of(10L, 11L, 12L));

        assertEquals(List.of(10L), t.allowed());
        assertEquals("A", t.labels().get(10L));
        assertEquals(List.of(11L, 12L), t.denied().stream().map(BulkItemResult::getId).toList());
        assertTrue(t.denied().stream().allMatch(r -> r.getStatus() == BulkItemResult.Status.FAILED));
    }

    @Test
    void archiveCascadesAndSkipsAlreadyArchived() {
        when(groupRepository.findByIdAndAccountId(10L, 1L)).thenReturn(Optional.of(group(10L, "A", GroupStatus.ACTIVE)));
        GroupResponse archived = new GroupResponse();
        archived.setAffectedDeviceCount(4);
        when(groupService.archive(1L, 10L)).thenReturn(archived);

        BulkItemResult ok = handler.apply(ctx, "ARCHIVE", 10L, null, Map.of());
        assertEquals(BulkItemResult.Status.SUCCEEDED, ok.getStatus());
        assertEquals("A", ok.getLabel());
        assertEquals(4, ok.getDetails().get("affectedDeviceCount"));

        when(groupRepository.findByIdAndAccountId(11L, 1L)).thenReturn(Optional.of(group(11L, "B", GroupStatus.ARCHIVED)));
        BulkItemResult skipped = handler.apply(ctx, "ARCHIVE", 11L, null, Map.of());
        assertEquals(BulkItemResult.Status.SKIPPED, skipped.getStatus());
        verify(groupService, never()).archive(1L, 11L);
    }

    @Test
    void modifyAppliesOnlyGivenFields() {
        when(groupRepository.findByIdAndAccountId(10L, 1L)).thenReturn(Optional.of(group(10L, "A", GroupStatus.ACTIVE)));

        handler.apply(ctx, "MODIFY", 10L, null, Map.of("timezone", "Asia/Kolkata"));

        ArgumentCaptor<UpdateGroupRequest> req = ArgumentCaptor.forClass(UpdateGroupRequest.class);
        verify(groupService).update(eq(1L), eq(10L), req.capture());
        assertEquals("Asia/Kolkata", req.getValue().getTimezone());
        assertNull(req.getValue().getKind());
        assertNull(req.getValue().getAddress());
        assertNull(req.getValue().getName());
    }

    @Test
    void modifyRejectsArchivedSites() {
        when(groupRepository.findByIdAndAccountId(11L, 1L)).thenReturn(Optional.of(group(11L, "B", GroupStatus.ARCHIVED)));
        ApiException e = assertThrows(ApiException.class,
                () -> handler.apply(ctx, "MODIFY", 11L, null, Map.of("timezone", "UTC")));
        assertEquals(Names.ERR_ARCHIVED, e.getMessageKey());
    }

    @Test
    void validatePayloadForModify() {
        assertKey("error.bulk.payload.invalid", Map.of());
        assertKey("error.bulk.payload.invalid", Map.of("name", "x"));
        assertKey(Names.ERR_TIMEZONE_INVALID, Map.of("timezone", "Mars/Olympus"));

        when(groupKindService.listForAccount(1L)).thenReturn(List.of(GroupKindResponse.builder().code("PLANT").build()));
        assertKey(Names.ERR_KIND_NOTFOUND, Map.of("kind", "NOPE"));
        Map<String, Object> ok = new HashMap<>();
        ok.put("kind", "PLANT");
        ok.put("address", null);
        assertDoesNotThrow(() -> handler.validatePayload(ctx, "MODIFY", ok));
        assertDoesNotThrow(() -> handler.validatePayload(ctx, "ARCHIVE", Map.of()));
    }

    @Test
    void eachActionNeedsItsOwnPrivilege() {
        assertEquals("group.archive", handler.requiredPrivilege("ARCHIVE"));
        assertEquals("group.update", handler.requiredPrivilege("MODIFY"));
        assertEquals("group.status", handler.requiredPrivilege("STATUS"));
    }

    @Test
    void statusChangesOnlyWhenDifferentAndRejectsArchived() {
        when(groupRepository.findByIdAndAccountId(10L, 1L)).thenReturn(Optional.of(group(10L, "A", GroupStatus.ACTIVE)));
        BulkItemResult ok = handler.apply(ctx, "STATUS", 10L, null, Map.of("status", "inactive"));
        assertEquals(BulkItemResult.Status.SUCCEEDED, ok.getStatus());
        verify(groupService).changeStatus(1L, 10L, GroupOperationalStatus.INACTIVE);

        BulkItemResult same = handler.apply(ctx, "STATUS", 10L, null, Map.of("status", "ACTIVE"));
        assertEquals(BulkItemResult.Status.SKIPPED, same.getStatus());
        assertEquals("Already ACTIVE", same.getError());

        when(groupRepository.findByIdAndAccountId(11L, 1L)).thenReturn(Optional.of(group(11L, "B", GroupStatus.ARCHIVED)));
        ApiException e = assertThrows(ApiException.class,
                () -> handler.apply(ctx, "STATUS", 11L, null, Map.of("status", "INACTIVE")));
        assertEquals(Names.ERR_ARCHIVED, e.getMessageKey());
    }

    @Test
    void validatePayloadForStatus() {
        assertDoesNotThrow(() -> handler.validatePayload(ctx, "STATUS", Map.of("status", "INACTIVE")));
        assertStatusKey("error.bulk.payload.invalid", Map.of());
        assertStatusKey("error.bulk.payload.invalid", Map.of("status", "ACTIVE", "kind", "PLANT"));
        assertStatusKey(Names.ERR_OPERATIONAL_STATUS_INVALID, Map.of("status", "PAUSED"));
    }

    private void assertStatusKey(String key, Map<String, Object> payload) {
        ApiException e = assertThrows(ApiException.class, () -> handler.validatePayload(ctx, "STATUS", payload));
        assertEquals(key, e.getMessageKey());
    }

    private void assertKey(String key, Map<String, Object> payload) {
        ApiException e = assertThrows(ApiException.class, () -> handler.validatePayload(ctx, "MODIFY", payload));
        assertEquals(key, e.getMessageKey());
    }

    private static Group group(Long id, String code, GroupStatus status) {
        Account account = new Account();
        account.setId(1L);
        Group s = new Group();
        s.setId(id);
        s.setAccount(account);
        s.setCode(code);
        s.setName(code);
        s.setStatus(status);
        return s;
    }
}
