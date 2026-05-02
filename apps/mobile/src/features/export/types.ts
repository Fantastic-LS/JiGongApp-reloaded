export type ExportScope = "ALL_WORKERS" | "SINGLE_WORKER";

export type ExportDateRange = {
  startDate?: string;
  endDate?: string;
};

export type WorkLogExportOptions = ExportDateRange & {
  scope: ExportScope;
  workerId?: string;
};

export type WorkLogExportRow = {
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

export type WorkLogExportResult = {
  fileName: string;
  mimeType: "text/csv;charset=utf-8";
  rowCount: number;
  content: string;
  rows: WorkLogExportRow[];
};
