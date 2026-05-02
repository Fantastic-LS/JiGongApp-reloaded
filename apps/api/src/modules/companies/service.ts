import {
  canCreateCompany,
  type CreateCompanyInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyRepository,
  type PublicCompany,
  type PublicCompanyMember
} from "./repository.js";

export type CompanyContextPayload = {
  company: PublicCompany | null;
  member: PublicCompanyMember | null;
};

export type CreateCompanyPayload = {
  company: PublicCompany;
  member: PublicCompanyMember;
};

export class CompaniesService {
  constructor(private readonly repository: CompanyRepository) {}

  async getStatus() {
    return {
      module: "companies",
      path: "/api/companies",
      description: "单公司协作上下文、公司创建和当前公司资料模块。",
      status: "implemented",
      endpoints: [
        "GET /api/companies",
        "GET /api/companies/current",
        "POST /api/companies"
      ]
    };
  }

  createCompany(
    currentUser: AuthenticatedUser,
    input: CreateCompanyInput
  ): Promise<CreateCompanyPayload> {
    return this.createCompanyInternal(currentUser, input);
  }

  private async createCompanyInternal(
    currentUser: AuthenticatedUser,
    input: CreateCompanyInput
  ): Promise<CreateCompanyPayload> {
    const hasMembership = await this.repository.hasActiveMembershipForUser(
      currentUser.id
    );

    if (!canCreateCompany(hasMembership)) {
      throw new ApiError(
        409,
        "ALREADY_IN_COMPANY",
        "当前账号已经加入公司，首版不支持多公司切换"
      );
    }

    const { company, member } = await this.repository.createCompany(
      input.name,
      currentUser
    );

    return {
      company: this.repository.toPublicCompany(company),
      member: this.repository.toPublicMember(member)
    };
  }

  async getCurrentCompanyContext(
    currentUser: AuthenticatedUser
  ): Promise<CompanyContextPayload> {
    const member = await this.repository.findActiveMembershipByUserId(currentUser.id);

    if (!member) {
      return { company: null, member: null };
    }

    const company = await this.repository.getCompany(member.companyId);

    if (!company) {
      return { company: null, member: null };
    }

    return {
      company: this.repository.toPublicCompany(company),
      member: this.repository.toPublicMember(member)
    };
  }

  async requireCompanyMember(
    currentUser: AuthenticatedUser,
    companyId: string
  ) {
    const member = await this.repository.findActiveMember(companyId, currentUser.id);

    if (!member) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "无权访问该公司");
    }

    const company = await this.repository.getCompany(companyId);

    if (!company) {
      throw new ApiError(404, "COMPANY_NOT_FOUND", "公司不存在或已删除");
    }

    return { company, member };
  }
}

export const companiesService = new CompaniesService(companiesRepository);
