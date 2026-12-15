package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.GroupPurgeResponse;
import com.plantpulse.account.model.Device;
import com.plantpulse.account.model.Group;
import com.plantpulse.account.model.GroupPurge;
import com.plantpulse.account.model.GroupStatus;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.repository.GroupPurgeRepository;
import com.plantpulse.account.repository.GroupRepository;
import com.plantpulse.account.service.GroupPurgeService;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class GroupPurgeServiceImpl implements GroupPurgeService {

    private static final Logger logger = LoggerFactory.getLogger(GroupPurgeServiceImpl.class);

    private final GroupRepository groupRepository;
    private final DeviceRepository deviceRepository;
    private final GroupPurgeRepository groupPurgeRepository;
    private final EntityManager entityManager;
    private final TransactionTemplate perGroupTx;
    private final int retentionDays;

    public GroupPurgeServiceImpl(GroupRepository groupRepository,
                                DeviceRepository deviceRepository,
                                GroupPurgeRepository groupPurgeRepository,
                                EntityManager entityManager,
                                PlatformTransactionManager transactionManager,
                                @Value("${plantpulse.archive.retention-days:30}") int retentionDays) {
        this.groupRepository = groupRepository;
        this.deviceRepository = deviceRepository;
        this.groupPurgeRepository = groupPurgeRepository;
        this.entityManager = entityManager;
        this.perGroupTx = new TransactionTemplate(transactionManager);
        this.perGroupTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.retentionDays = retentionDays;
    }

    @Override
    public int purgeExpired() {
        return purgeExpired(OffsetDateTime.now().minusDays(retentionDays));
    }

    @Override
    public int purgeExpired(OffsetDateTime cutoff) {
        List<Long> groupIds = groupRepository.findByStatusAndArchivedAtBefore(GroupStatus.ARCHIVED, cutoff).stream()
                .map(Group::getId)
                .collect(Collectors.toList());
        int purged = 0;
        for (Long groupId : groupIds) {
            try {
                Boolean done = perGroupTx.execute(status -> purgeOne(groupId, cutoff));
                if (Boolean.TRUE.equals(done)) {
                    purged++;
                }
            } catch (Exception e) {
                logger.error("Group purge failed for group {}: {}", groupId, e.getMessage(), e);
            }
        }
        logger.info("Group purge finished: {} of {} expired groups deleted (cutoff {})", purged, groupIds.size(), cutoff);
        return purged;
    }

    /** Deletes one group and every row that hangs off it; there are no DB foreign keys to cascade. */
    private boolean purgeOne(Long groupId, OffsetDateTime cutoff) {
        Group group = groupRepository.findById(groupId).orElse(null);
        if (group == null || group.getStatus() != GroupStatus.ARCHIVED
                || group.getArchivedAt() == null || !group.getArchivedAt().isBefore(cutoff)) {
            return false;
        }
        Long accountId = group.getAccount().getId();
        List<Device> devices = deviceRepository.findByGroupId(groupId);
        List<Long> deviceIds = devices.stream().map(Device::getId).collect(Collectors.toList());
        List<String> deviceCodes = devices.stream().map(Device::getDeviceCode).sorted().collect(Collectors.toList());

        if (!deviceIds.isEmpty()) {
            nativeDelete("DELETE FROM device_io_mappings WHERE device_id IN (:ids)", "ids", deviceIds);
            nativeDelete("DELETE FROM custom_field_values WHERE entity_id IN (:ids)", "ids", deviceIds);
            nativeDelete("DELETE FROM devices WHERE id IN (:ids)", "ids", deviceIds);
        }
        nativeDelete("DELETE FROM membership_groups WHERE group_id = :id", "id", groupId);
        entityManager.createNativeQuery(
                        "DELETE FROM integration_bindings WHERE group_code = :code "
                                + "AND integration_id IN (SELECT id FROM integrations WHERE account_id = :accountId)")
                .setParameter("code", group.getCode())
                .setParameter("accountId", accountId)
                .executeUpdate();
        nativeDelete("DELETE FROM groups WHERE id = :id", "id", groupId);

        GroupPurge tombstone = new GroupPurge();
        tombstone.setAccountId(accountId);
        tombstone.setGroupId(groupId);
        tombstone.setGroupCode(group.getCode());
        tombstone.setArchivedAt(group.getArchivedAt());
        tombstone.setPurgedAt(OffsetDateTime.now());
        tombstone.setDeviceCount(deviceCodes.size());
        tombstone.setDeviceCodes(deviceCodes.isEmpty() ? null : String.join(",", deviceCodes));
        groupPurgeRepository.save(tombstone);

        logger.info("Purged group {} ({}) for account {} with {} devices", group.getCode(), groupId, accountId, deviceCodes.size());
        return true;
    }

    private void nativeDelete(String sql, String param, Object value) {
        entityManager.createNativeQuery(sql).setParameter(param, value).executeUpdate();
    }

    @Override
    public List<GroupPurgeResponse> listPurges(Long accountId, OffsetDateTime since) {
        OffsetDateTime from = since != null ? since : OffsetDateTime.parse("1970-01-01T00:00:00Z");
        return groupPurgeRepository.findByAccountIdAndPurgedAtAfterOrderByPurgedAtAsc(accountId, from).stream()
                .map(p -> GroupPurgeResponse.builder()
                        .accountId(p.getAccountId())
                        .groupId(p.getGroupId())
                        .groupCode(p.getGroupCode())
                        .archivedAt(p.getArchivedAt())
                        .purgedAt(p.getPurgedAt())
                        .deviceCount(p.getDeviceCount())
                        .deviceCodes(p.getDeviceCodes() == null ? List.of() : Arrays.asList(p.getDeviceCodes().split(",")))
                        .build())
                .collect(Collectors.toList());
    }
}
