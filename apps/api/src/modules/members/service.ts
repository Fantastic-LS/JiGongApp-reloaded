import {
  canManageMemberRole,
  canRemoveMemberRole,
  type UpdateMemberRoleInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyRepository,
  type PublicCompanyMember
} from "../companies/repository.js";

export class MembersService {
  constructor(private readonly repository: CompanyRepository) {}

  async getStatus() {
    return {
      module: "members",
      path: "/api/members",
      description: "公司成员列表、角色管理和成员移除模块。",
      status: "implemented",
      endpoints: [
        "GET /api/members",
        "GET /api/members/list?companyId=...",
        "PATCH /api/members/:memberId/role",
        "DELETE /api/members/:memberId"
      ]
    };
  }

  async listMembers(
    currentUser: AuthenticatedUser,
    companyId: string
  ): Promise<PublicCompanyMember[]> {
    const actor = await this.repository.findActiveMember(companyId, currentUser.id);

    if (!actor) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权查看该公司成员");
    }

    const members = await this.repository.listActiveMembers(companyId);

    return members.map((member) => this.repository.toPublicMember(member));
  }

  async updateMemberRole(
    currentUser: AuthenticatedUser,
    memberId: string,
    input: UpdateMemberRoleInput
  ): Promise<PublicCompanyMember> {
    const target = await this.repository.findMemberById(memberId);

    if (!target || target.removedAt) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", "成员不存在或已移除");
    }

    const actor = await this.repository.findActiveMember(
      target.companyId,
      currentUser.id
    );

    if (!actor) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权管理该公司成员");
    }

    if (!canManageMemberRole(actor.role, input.role) || target.role === "MAIN_BOSS") {
      throw new ApiError(403, "PERMISSION_DENIED", "当前角色不能修改该成员角色");
    }

    return this.repository.toPublicMember(
      await this.repository.updateMemberRole(target, input.role)
    );
  }

  async removeMember(
    currentUser: AuthenticatedUser,
    memberId: string
  ): Promise<PublicCompanyMember> {
    const target = await this.repository.findMemberById(memberId);

    if (!target || target.removedAt) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", "成员不存在或已移除");
    }

    const actor = await this.repository.findActiveMember(
      target.companyId,
      currentUser.id
    );

    if (!actor) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权管理该公司成员");
    }

    if (
      target.userId === currentUser.id ||
      !canRemoveMemberRole(actor.role, target.role)
    ) {
      throw new ApiError(403, "PERMISSION_DENIED", "当前角色不能移除该成员");
    }

    return this.repository.toPublicMember(await this.repository.removeMember(target));
  }
}

export const membersService = new MembersService(companiesRepository);
