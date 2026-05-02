import {
  InvitationStatus,
  canAcceptInvitation,
  canInviteMemberRole,
  type InviteMemberInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyRepository,
  type PublicInvitation
} from "../companies/repository.js";

export class InvitationsService {
  constructor(private readonly repository: CompanyRepository) {}

  async getStatus() {
    return {
      module: "invitations",
      path: "/api/invitations",
      description: "手机号邀请、登录后待处理邀请和接受邀请模块。",
      status: "implemented",
      endpoints: [
        "GET /api/invitations",
        "GET /api/invitations/pending",
        "POST /api/invitations",
        "POST /api/invitations/:invitationId/accept"
      ]
    };
  }

  async listCompanyInvitations(
    currentUser: AuthenticatedUser,
    companyId: string
  ): Promise<PublicInvitation[]> {
    const actor = await this.repository.findActiveMember(companyId, currentUser.id);

    if (!actor) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权访问该公司邀请");
    }

    const invitations = await this.repository.listInvitationsForCompany(companyId);

    return invitations.map((invitation) =>
      this.repository.toPublicInvitation(invitation)
    );
  }

  async listPendingInvitations(
    currentUser: AuthenticatedUser
  ): Promise<PublicInvitation[]> {
    const invitations = await this.repository.listPendingInvitationsForPhone(
      currentUser.phone
    );

    return invitations.map((invitation) =>
      this.repository.toPublicInvitation(invitation)
    );
  }

  async inviteMember(
    currentUser: AuthenticatedUser,
    input: InviteMemberInput
  ): Promise<PublicInvitation> {
    const actor = await this.repository.findActiveMember(
      input.companyId,
      currentUser.id
    );

    if (!actor) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权访问该公司");
    }

    if (!canInviteMemberRole(actor.role, input.role)) {
      throw new ApiError(403, "PERMISSION_DENIED", "当前角色不能邀请该成员角色");
    }

    const members = await this.repository.listActiveMembers(input.companyId);
    const existingMember = members.find((member) => member.phone === input.phone);

    if (existingMember) {
      throw new ApiError(409, "MEMBER_ALREADY_EXISTS", "该手机号已经是公司成员");
    }

    const existingInvitation = await this.repository.findPendingInvitation(
      input.companyId,
      input.phone
    );

    if (existingInvitation) {
      throw new ApiError(409, "INVITATION_ALREADY_PENDING", "该手机号已有待处理邀请");
    }

    const invitation = await this.repository.createInvitation({
      companyId: input.companyId,
      phone: input.phone,
      role: input.role,
      invitedByUserId: currentUser.id
    });

    return this.repository.toPublicInvitation(invitation);
  }

  async acceptInvitation(
    currentUser: AuthenticatedUser,
    invitationId: string
  ) {
    if (!canAcceptInvitation()) {
      throw new ApiError(403, "PERMISSION_DENIED", "当前账号不能接受邀请");
    }

    const invitation = await this.repository.findInvitationById(invitationId);

    if (!invitation) {
      throw new ApiError(404, "INVITATION_NOT_FOUND", "邀请不存在");
    }

    const now = new Date();

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ApiError(409, "INVITATION_NOT_PENDING", "邀请已处理，不能重复接受");
    }

    if (invitation.expiresAt <= now) {
      await this.repository.expireInvitation(invitation, now);
      throw new ApiError(410, "INVITATION_EXPIRED", "邀请已过期");
    }

    if (invitation.phone !== currentUser.phone) {
      throw new ApiError(403, "INVITATION_PHONE_MISMATCH", "该邀请不属于当前手机号");
    }

    if (await this.repository.hasActiveMembershipForUser(currentUser.id)) {
      throw new ApiError(
        409,
        "ALREADY_IN_COMPANY",
        "当前账号已经加入公司，首版不支持多公司切换"
      );
    }

    const member = await this.repository.createMemberFromInvitation(
      invitation,
      currentUser,
      now
    );
    const company = await this.repository.getCompany(member.companyId);

    if (!company) {
      throw new ApiError(404, "COMPANY_NOT_FOUND", "公司不存在或已删除");
    }

    return {
      invitation: this.repository.toPublicInvitation(invitation),
      company: this.repository.toPublicCompany(company),
      member: this.repository.toPublicMember(member)
    };
  }
}

export const invitationsService = new InvitationsService(companiesRepository);
