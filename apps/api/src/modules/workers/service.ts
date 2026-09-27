import {
  Role,
  canAssignWorker,
  canCreateWorker,
  canDeleteWorker,
  canEditWorker,
  canViewWorker,
  type CreateWorkerInput,
  type UpdateWorkerInput,
  type WorkerListFilterInput
} from "@worklog/shared";

import { ApiError } from "../_shared/apiErrors.js";
import type { AuthenticatedUser } from "../auth/service.js";
import {
  companiesRepository,
  type CompanyMemberRecord,
  type CompanyRepository
} from "../companies/repository.js";
import {
  workersRepository,
  type PublicWorker,
  type PublicWorkerDetail,
  type WorkersRepository
} from "./repository.js";

type WorkerDetailRange = {
  startDate?: string;
  endDate?: string;
};

export class WorkersService {
  constructor(
    private readonly repository: WorkersRepository,
    private readonly companyRepository: CompanyRepository
  ) {}

  async getStatus() {
    return {
      module: "workers",
      path: "/api/workers",
      description:
        "Worker list, search, ownership filter, detail, create, edit, and soft delete module.",
      status: "implemented",
      endpoints: [
        "GET /api/workers",
        "GET /api/workers/list?companyId=...",
        "POST /api/workers",
        "GET /api/workers/:workerId",
        "PATCH /api/workers/:workerId",
        "DELETE /api/workers/:workerId"
      ]
    };
  }

  async listWorkers(
    currentUser: AuthenticatedUser,
    filter: WorkerListFilterInput
  ): Promise<PublicWorker[]> {
    const actor = await this.requireCompanyMember(filter.companyId, currentUser.id);
    const search = filter.search?.toLowerCase();
    const workers = await this.repository.listCompanyWorkers(filter.companyId);

    return workers
      .filter((worker) => canViewWorker(actor.role, worker.ownerMemberId, actor.id))
      .filter((worker) => {
        if (!search) {
          return true;
        }

        return (
          worker.name.toLowerCase().includes(search) ||
          (worker.phone?.toLowerCase().includes(search) ?? false)
        );
      })
      .filter((worker) => {
        if (actor.role === Role.TEAM_LEADER || !filter.ownerMemberId) {
          return true;
        }

        if (filter.ownerMemberId === "UNASSIGNED") {
          return worker.ownerMemberId === null;
        }

        return worker.ownerMemberId === filter.ownerMemberId;
      })
      .map((worker) => this.repository.toPublicWorker(worker));
  }

  async createWorker(
    currentUser: AuthenticatedUser,
    input: CreateWorkerInput
  ): Promise<PublicWorker> {
    const actor = await this.requireCompanyMember(input.companyId, currentUser.id);
    const ownerMemberId = this.resolveCreateOwner(actor, input.ownerMemberId ?? null);

    if (!canCreateWorker(actor.role, ownerMemberId, actor.id)) {
      throw new ApiError(
        403,
        "PERMISSION_DENIED",
        "Current role cannot create a worker with this owner"
      );
    }

    await this.assertValidOwner(input.companyId, ownerMemberId);

    return this.repository.toPublicWorker(
      await this.repository.createWorker({
        companyId: input.companyId,
        name: input.name,
        phone: input.phone ?? null,
        ownerMemberId,
        remark: input.remark ?? null,
        currentUserId: currentUser.id
      })
    );
  }

  async getWorkerDetail(
    currentUser: AuthenticatedUser,
    workerId: string,
    range?: WorkerDetailRange
  ): Promise<PublicWorkerDetail> {
    const worker = await this.requireWorker(workerId);
    const actor = await this.requireCompanyMember(worker.companyId, currentUser.id);

    if (!canViewWorker(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot view this worker");
    }

    return this.repository.getWorkerDetail(worker, range);
  }

  async updateWorker(
    currentUser: AuthenticatedUser,
    workerId: string,
    input: UpdateWorkerInput
  ): Promise<PublicWorker> {
    const worker = await this.requireWorker(workerId);
    const actor = await this.requireCompanyMember(worker.companyId, currentUser.id);

    if (!canEditWorker(actor.role, worker.ownerMemberId, actor.id)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot edit this worker");
    }

    if (
      input.ownerMemberId !== undefined &&
      input.ownerMemberId !== worker.ownerMemberId
    ) {
      if (!canAssignWorker(actor.role)) {
        throw new ApiError(403, "PERMISSION_DENIED", "Cannot change worker owner");
      }

      await this.assertValidOwner(worker.companyId, input.ownerMemberId);
    }

    const updateInput: {
      name?: string;
      phone?: string | null;
      ownerMemberId?: string | null;
      remark?: string | null;
      currentUserId: string;
    } = {
      currentUserId: currentUser.id
    };

    if (input.name !== undefined) {
      updateInput.name = input.name;
    }

    if (input.phone !== undefined) {
      updateInput.phone = input.phone;
    }

    if (input.ownerMemberId !== undefined) {
      updateInput.ownerMemberId = input.ownerMemberId;
    }

    if (input.remark !== undefined) {
      updateInput.remark = input.remark;
    }

    return this.repository.toPublicWorker(await this.repository.updateWorker(worker, updateInput));
  }

  async deleteWorker(
    currentUser: AuthenticatedUser,
    workerId: string
  ): Promise<PublicWorker> {
    const worker = await this.requireWorker(workerId);
    const actor = await this.requireCompanyMember(worker.companyId, currentUser.id);

    if (!canDeleteWorker(actor.role)) {
      throw new ApiError(403, "PERMISSION_DENIED", "Cannot delete workers");
    }

    return this.repository.toPublicWorker(
      await this.repository.softDeleteWorker(worker, currentUser.id)
    );
  }

  private resolveCreateOwner(
    actor: CompanyMemberRecord,
    requestedOwnerMemberId: string | null
  ): string | null {
    if (actor.role === Role.TEAM_LEADER) {
      return actor.id;
    }

    if (actor.role === Role.DEPUTY_BOSS && requestedOwnerMemberId) {
      throw new ApiError(
        403,
        "PERMISSION_DENIED",
        "Deputy boss cannot assign worker owner"
      );
    }

    return requestedOwnerMemberId;
  }

  private async assertValidOwner(
    companyId: string,
    ownerMemberId: string | null
  ): Promise<void> {
    if (!ownerMemberId) {
      return;
    }

    const owner = await this.companyRepository.findMemberById(ownerMemberId);

    if (!owner || owner.removedAt || owner.companyId !== companyId) {
      throw new ApiError(
        400,
        "INVALID_OWNER_MEMBER",
        "Worker owner member does not exist"
      );
    }

    if (owner.role !== Role.TEAM_LEADER) {
      throw new ApiError(
        400,
        "INVALID_OWNER_MEMBER",
        "Worker owner must be a team leader"
      );
    }
  }

  private async requireCompanyMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord> {
    const member = await this.companyRepository.findActiveMember(companyId, userId);

    if (!member) {
      throw new ApiError(
        403,
        "COMPANY_ACCESS_DENIED",
        "Cannot access workers in this company"
      );
    }

    return member;
  }

  private async requireWorker(workerId: string) {
    const worker = await this.repository.findWorkerById(workerId);

    if (!worker || worker.deletedAt) {
      throw new ApiError(
        404,
        "WORKER_NOT_FOUND",
        "Worker does not exist or has been deleted"
      );
    }

    return worker;
  }
}

export const workersService = new WorkersService(
  workersRepository,
  companiesRepository
);
