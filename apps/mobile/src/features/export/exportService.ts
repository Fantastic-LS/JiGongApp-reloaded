import {
  canExportAllData,
  canExportWorkerData,
  getWorkUnitLabel,
  getWorkUnitValue
} from "@worklog/shared";

import type { CompanyMember } from "@/features/company/types";
import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";
import type { LocalWorkLog, WorkLogListFilters } from "@/features/work-log/types";
import { workLogService } from "@/features/work-log/workLogService";

import type {
  ExportDateRange,
  WorkLogExportOptions,
  WorkLogExportResult,
  WorkLogExportRow
} from "./types";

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

function isBusinessDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeDateRange(range: ExportDateRange): ExportDateRange {
  const normalized: ExportDateRange = {};
  const startDate = range.startDate?.trim();
  const endDate = range.endDate?.trim();

  if (startDate) {
    if (!isBusinessDate(startDate)) {
      throw new Error("开始日期必须使用 YYYY-MM-DD");
    }

    normalized.startDate = startDate;
  }

  if (endDate) {
    if (!isBusinessDate(endDate)) {
      throw new Error("结束日期必须使用 YYYY-MM-DD");
    }

    normalized.endDate = endDate;
  }

  if (normalized.startDate && normalized.endDate && normalized.startDate > normalized.endDate) {
    throw new Error("开始日期不能晚于结束日期");
  }

  return normalized;
}

function getOwnerLabel(worker: LocalWorker, members: readonly CompanyMember[]): string {
  if (!worker.ownerMemberId) {
    return "未分配";
  }

  const owner = members.find((member) => member.id === worker.ownerMemberId);
  return owner ? `组长 ${owner.phone}` : "未知组长";
}

function getRecorderLabel(userId: string, members: readonly CompanyMember[]): string {
  const member = members.find((item) => item.userId === userId);
  return member ? member.phone : userId;
}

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

function getRangeToken(range: ExportDateRange): string {
  return `${range.startDate ?? "from-start"}_${range.endDate ?? "to-end"}`;
}

function createFileName(options: WorkLogExportOptions, range: ExportDateRange): string {
  const scopeToken =
    options.scope === "SINGLE_WORKER" && options.workerId
      ? `worker_${options.workerId}`
      : "all_workers";

  return `worklog_export_${scopeToken}_${getRangeToken(range)}.csv`;
}

function compareExportLogs(left: LocalWorkLog, right: LocalWorkLog): number {
  const dateOrder = left.workDate.localeCompare(right.workDate);

  if (dateOrder !== 0) {
    return dateOrder;
  }

  return left.createdAt.localeCompare(right.createdAt);
}

function toExportRow(
  workLog: LocalWorkLog,
  worker: LocalWorker,
  members: readonly CompanyMember[]
): WorkLogExportRow {
  return {
    workerName: worker.name,
    workerPhone: worker.phone ?? "",
    ownerTeamLeader: getOwnerLabel(worker, members),
    workDate: workLog.workDate,
    workUnitLabel: getWorkUnitLabel(workLog.workUnit),
    workUnitValue: getWorkUnitValue(workLog.workUnit),
    remark: workLog.remark ?? "",
    recorder: getRecorderLabel(workLog.createdBy, members),
    createdAt: workLog.createdAt,
    updatedAt: workLog.updatedAt
  };
}

export const exportService = {
  async exportWorkLogs(
    context: WorkerMutationContext,
    members: readonly CompanyMember[],
    options: WorkLogExportOptions
  ): Promise<WorkLogExportResult> {
    const range = normalizeDateRange(options);
    const visibleWorkers = await workLogService.listVisibleWorkers(context);
    const workerById = new Map(visibleWorkers.map((worker) => [worker.id, worker]));
    let targetWorkers = visibleWorkers;

    if (options.scope === "ALL_WORKERS") {
      if (!canExportAllData(context.role)) {
        throw new Error("当前角色不能导出全部工人数据");
      }
    } else {
      if (!options.workerId) {
        throw new Error("请选择要导出的工人");
      }

      const worker = workerById.get(options.workerId);

      if (
        !worker ||
        !canExportWorkerData(context.role, worker.ownerMemberId, context.currentMemberId)
      ) {
        throw new Error("当前角色不能导出该工人数据");
      }

      targetWorkers = [worker];
    }

    const targetWorkerIds = new Set(targetWorkers.map((worker) => worker.id));
    const workLogFilters: Omit<WorkLogListFilters, "companyId"> = {};

    if (range.startDate) {
      workLogFilters.startDate = range.startDate;
    }

    if (range.endDate) {
      workLogFilters.endDate = range.endDate;
    }

    if (options.scope === "SINGLE_WORKER" && options.workerId) {
      workLogFilters.workerId = options.workerId;
    }

    const workLogs = await workLogService.listWorkLogs(context, workLogFilters);
    const rows = workLogs
      .filter((workLog) => targetWorkerIds.has(workLog.workerId))
      .sort(compareExportLogs)
      .map((workLog) => {
        const worker = workerById.get(workLog.workerId);

        if (!worker) {
          return null;
        }

        return toExportRow(workLog, worker, members);
      })
      .filter((row): row is WorkLogExportRow => row !== null);

    return {
      fileName: createFileName(options, range),
      mimeType: "text/csv;charset=utf-8",
      rowCount: rows.length,
      content: toCsv(rows),
      rows
    };
  }
};
