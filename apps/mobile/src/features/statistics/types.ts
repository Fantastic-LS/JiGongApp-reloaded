export type MonthlySummaryWorkerRow = {
  workerId: string;
  workerName: string;
  workerPhone: string | null;
  ownerMemberId: string | null;
  totalWorkDays: number;
  recordCount: number;
};

export type MonthlySummary = {
  month: string;
  startDate: string;
  endDate: string;
  visibleWorkerCount: number;
  workersWithRecordsCount: number;
  totalWorkDays: number;
  totalRecordCount: number;
  rows: MonthlySummaryWorkerRow[];
};
