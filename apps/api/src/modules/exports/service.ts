import {
  canExportAllData,
  canExportWorkerData,
  canViewWorker,
  getWorkUnitLabel,
  getWorkUnitValue,
  type WorkLogExportRequestInput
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
  type WorkerRecord,
  type WorkersRepository
} from "../workers/repository.js";
import {
  workLogsRepository,
  type WorkLogRecord,
  type WorkLogsRepository
} from "../work-logs/repository.js";

type WorkLogExportRow = {
  workerName: string;
  workerPhone: string;
  ownerTeamLeader: string;
  workDate: string;
  workUnitLabel: string;
  workUnitValue: number;
  remark: string;
  recorder: string;
  createdAt: string;
  updatedAt: string;
};

type WorkLogExportResult = {
  fileName: string;
  mimeType: "text/csv;charset=utf-8";
  rowCount: number;
  content: string;
  rows: WorkLogExportRow[];
};

const csvHeaders = [
  "工人姓名",
  "工人手机号",
  "归属组长",
  "记工日期",
  "工种",
  "工日数",
  "备注",
  "记录人",
  "创建时间",
  "更新时间"
] as const;

function escapeCsvCell(value: string | number): string {
  const text = String(value);

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsv(rows: readonly WorkLogExportRow[]): string {
  const lines = [
    csvHeaders.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      [
        row.workerName,
        row.workerPhone,
        row.ownerTeamLeader,
        row.workDate,
        row.workUnitLabel,
        row.workUnitValue,
        row.remark,
        row.recorder,
        row.createdAt,
        row.updatedAt
      ]
        .map(escapeCsvCell)
        .join(",")
    )
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

function getRangeToken(input: Pick<WorkLogExportRequestInput, "startDate" | "endDate">): string {
  return `${input.startDate ?? "from-start"}_${input.endDate ?? "to-end"}`;
}

function createFileName(input: WorkLogExportRequestInput): string {
  const scopeToken =
    input.scope === "SINGLE_WORKER" && input.workerId
      ? `worker_${input.workerId}`
      : "all_workers";

  return `worklog_export_${scopeToken}_${getRangeToken(input)}.csv`;
}

function compareExportLogs(left: WorkLogRecord, right: WorkLogRecord): number {
  const dateOrder = left.workDate.localeCompare(right.workDate);

  if (dateOrder !== 0) {
    return dateOrder;
  }

  return left.createdAt.getTime() - right.createdAt.getTime();
}

export class ExportsService {
  constructor(
    private readonly companyRepository: CompanyRepository,
    private readonly workerRepository: WorkersRepository,
    private readonly workLogRepository: WorkLogsRepository
  ) {}

  async getStatus() {
    return {
      module: "exports",
      path: "/api/exports",
      description: "Excel 导出和导出权限边界模块。",
      status: "implemented" as const,
      endpoints: [
        "GET /api/exports",
        "POST /api/exports/work-logs"
      ]
    };
  }

  async exportWorkLogs(
    currentUser: AuthenticatedUser,
    input: WorkLogExportRequestInput
  ): Promise<WorkLogExportResult> {
    const actor = await this.requireCompanyMember(input.companyId, currentUser.id);
    const members = await this.companyRepository.listActiveMembers(input.companyId);
    const visibleWorkers = (await this.workerRepository.listCompanyWorkers(input.companyId)).filter(
      (worker) => canViewWorker(actor.role, worker.ownerMemberId, actor.id)
    );
    const workerById = new Map(visibleWorkers.map((worker) => [worker.id, worker]));
    let targetWorkers = visibleWorkers;

    if (input.scope === "ALL_WORKERS") {
      if (!canExportAllData(actor.role)) {
        throw new ApiError(403, "PERMISSION_DENIED", "当前角色不能导出全部工人数据");
      }
    } else {
      const worker = input.workerId ? workerById.get(input.workerId) : null;

      if (
        !worker ||
        !canExportWorkerData(actor.role, worker.ownerMemberId, actor.id)
      ) {
        throw new ApiError(403, "PERMISSION_DENIED", "当前角色不能导出该工人数据");
      }

      targetWorkers = [worker];
    }

    const targetWorkerIds = new Set(targetWorkers.map((worker) => worker.id));
    const filters: {
      companyId: string;
      workerId?: string;
      startDate?: string;
      endDate?: string;
    } = {
      companyId: input.companyId
    };

    if (input.scope === "SINGLE_WORKER" && input.workerId) {
      filters.workerId = input.workerId;
    }

    if (input.startDate !== undefined) {
      filters.startDate = input.startDate;
    }

    if (input.endDate !== undefined) {
      filters.endDate = input.endDate;
    }

    const workLogs = await this.workLogRepository.listCompanyWorkLogs(filters);
    const rows = workLogs
      .filter((workLog) => targetWorkerIds.has(workLog.workerId))
      .sort(compareExportLogs)
      .map((workLog) => {
        const worker = workerById.get(workLog.workerId);

        if (!worker) {
          return null;
        }

        return this.toExportRow(workLog, worker, members);
      })
      .filter((row): row is WorkLogExportRow => row !== null);

    return {
      fileName: createFileName(input),
      mimeType: "text/csv;charset=utf-8",
      rowCount: rows.length,
      content: toCsv(rows),
      rows
    };
  }

  private toExportRow(
    workLog: WorkLogRecord,
    worker: WorkerRecord,
    members: readonly CompanyMemberRecord[]
  ): WorkLogExportRow {
    return {
      workerName: worker.name,
      workerPhone: worker.phone ?? "",
      ownerTeamLeader: this.getOwnerLabel(worker, members),
      workDate: workLog.workDate,
      workUnitLabel: getWorkUnitLabel(workLog.workUnit),
      workUnitValue: getWorkUnitValue(workLog.workUnit),
      remark: workLog.remark ?? "",
      recorder: this.getRecorderLabel(workLog.createdBy, members),
      createdAt: workLog.createdAt.toISOString(),
      updatedAt: workLog.updatedAt.toISOString()
    };
  }

  private getOwnerLabel(worker: WorkerRecord, members: readonly CompanyMemberRecord[]): string {
    if (!worker.ownerMemberId) {
      return "未分配";
    }

    const owner = members.find((member) => member.id === worker.ownerMemberId);
    return owner ? `组长 ${owner.phone}` : "未知组长";
  }

  private getRecorderLabel(userId: string, members: readonly CompanyMemberRecord[]): string {
    const member = members.find((item) => item.userId === userId);
    return member ? member.phone : userId;
  }

  private async requireCompanyMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord> {
    const member = await this.companyRepository.findActiveMember(companyId, userId);

    if (!member) {
      throw new ApiError(403, "COMPANY_ACCESS_DENIED", "Cannot export data in this company");
    }

    return member;
  }
}

export const exportsService = new ExportsService(
  companiesRepository,
  workersRepository,
  workLogsRepository
);
