package com.plantpulse.account.service;

import com.plantpulse.account.dto.InviteMemberRequest;
import com.plantpulse.account.dto.MemberResponse;
import com.plantpulse.account.dto.UpdateMemberRequest;
import com.plantpulse.account.model.Role;
import java.util.List;

public interface MembershipService {
    List<MemberResponse> listMembers(Long accountId);
    MemberResponse updateMember(Long accountId, Long targetUserId, UpdateMemberRequest request, Role actorRole);
    MemberResponse inviteMember(Long accountId, InviteMemberRequest request);
    void removeMember(Long accountId, Long userId);
}
