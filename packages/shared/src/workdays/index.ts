import { WorkUnit, type WorkUnit as WorkUnitValue } from "../domain/enums.js";

export type WorkUnitLogLike = {
  workUnit: WorkUnitValue;
};

export type WorkUnitBucket = {
  count: number;
  value: number;
};

export type WorkUnitSummary = {
  totalEntries: number;
  totalValue: number;
  normalValue: number;
  overtimeValue: number;
  byUnit: Record<WorkUnitValue, WorkUnitBucket>;
};

export type BusinessMonthRange = {
  month: string;
  startDate: string;
  endDate: string;
};

export const WORK_UNIT_LABELS = {
  [WorkUnit.HALF_DAY]: "半天",
  [WorkUnit.FULL_DAY]: "一天",
  [WorkUnit.OVERTIME_HALF_DAY]: "加班半天"
} as const satisfies Record<WorkUnitValue, string>;

function padDatePart(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatBusinessDate(date = new Date()): string {
  return [
    date.getFullYear(),
    padDatePart(date.getMonth() + 1),
    padDatePart(date.getDate())
  ].join("-");
}

export function getCurrentBusinessDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") =>
    parts.find((item) => item.type === type)?.value ?? "";

  return [part("year"), part("month"), part("day")].join("-");
}

export function isHistoricalBusinessDate(
  value: string,
  today = getCurrentBusinessDate()
): boolean {
  return value < today;
}

export function formatBusinessMonth(date = new Date()): string {
  return [date.getFullYear(), padDatePart(date.getMonth() + 1)].join("-");
}

export function isBusinessMonth(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false;
  }

  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function getBusinessMonthRange(month: string): BusinessMonthRange {
  if (!isBusinessMonth(month)) {
    throw new Error("Business month must use YYYY-MM");
  }

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const lastDay = new Date(year, monthNumber, 0).getDate();

  return {
    month,
    startDate: `${month}-01`,
    endDate: `${month}-${padDatePart(lastDay)}`
  };
}

export function addBusinessMonths(month: string, offset: number): string {
  const range = getBusinessMonthRange(month);
  const year = Number(range.month.slice(0, 4));
  const monthIndex = Number(range.month.slice(5, 7)) - 1;

  return formatBusinessMonth(new Date(year, monthIndex + offset, 1));
}

export function getWorkUnitLabel(workUnit: WorkUnitValue): string {
  return WORK_UNIT_LABELS[workUnit];
}

export function getWorkUnitValue(workUnit: WorkUnitValue): number {
  switch (workUnit) {
    case WorkUnit.HALF_DAY:
      return 0.5;
    case WorkUnit.FULL_DAY:
      return 1;
    case WorkUnit.OVERTIME_HALF_DAY:
      return 0.5;
  }
}

export function summarizeWorkUnits(workLogs: readonly WorkUnitLogLike[]): WorkUnitSummary {
  const summary: WorkUnitSummary = {
    totalEntries: 0,
    totalValue: 0,
    normalValue: 0,
    overtimeValue: 0,
    byUnit: {
      [WorkUnit.HALF_DAY]: { count: 0, value: 0 },
      [WorkUnit.FULL_DAY]: { count: 0, value: 0 },
      [WorkUnit.OVERTIME_HALF_DAY]: { count: 0, value: 0 }
    }
  };

  for (const workLog of workLogs) {
    const value = getWorkUnitValue(workLog.workUnit);
    const bucket = summary.byUnit[workLog.workUnit];

    bucket.count += 1;
    bucket.value += value;
    summary.totalEntries += 1;
    summary.totalValue += value;

    if (workLog.workUnit === WorkUnit.OVERTIME_HALF_DAY) {
      summary.overtimeValue += value;
    } else {
      summary.normalValue += value;
    }
  }

  return summary;
}
