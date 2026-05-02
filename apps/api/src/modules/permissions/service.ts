import { getRoleCapabilities } from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyRepository
} from "../companies/repository.js";

export class PermissionsService {
  constructor(private readonly repository: CompanyRepository) {}

  async getStatus() {
    return {
      module: "permissions",
      path: "/api/permissions",
      description: "当前成员角色能力和服务端权限判断模块。",
      status: "implemented",
      endpoints: [
        "GET /api/permissions",
        "GET /api/permissions/current?companyId=..."
      ]
    };
  }

  async getCurrentPermissions(currentUser: AuthenticatedUser, companyId: string) {
    const member = await this.repository.findActiveMember(companyId, currentUser.id);

    if (!member) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权查看该公司权限");
    }

    const company = await this.repository.getCompany(companyId);

    if (!company) {
      throw new ApiError(404, "COMPANY_NOT_FOUND", "公司不存在或已删除");
    }

    return {
      company: this.repository.toPublicCompany(company),
      member: this.repository.toPublicMember(member),
      capabilities: getRoleCapabilities(member.role)
    };
  }
}

export const permissionsService = new PermissionsService(companiesRepository);
