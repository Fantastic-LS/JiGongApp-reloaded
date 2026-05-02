import { describe, expect, it } from "vitest";

import { WorkUnit } from "../domain/enums.js";
import {
  addBusinessMonths,
  formatBusinessDate,
  formatBusinessMonth,
  getBusinessMonthRange,
  getWorkUnitLabel,
  getWorkUnitValue,
  isBusinessMonth,
  summarizeWorkUnits
} from "../workdays/index.js";

describe("workday helpers", () => {
  it("formats business dates with local calendar parts", () => {
    expect(formatBusinessDate(new Date(2026, 4, 1, 12, 30, 0))).toBe("2026-05-01");
  });

  it("formats and shifts business months with local calendar parts", () => {
    expect(formatBusinessMonth(new Date(2026, 4, 1, 12, 30, 0))).toBe("2026-05");
    expect(addBusinessMonths("2026-01", -1)).toBe("2025-12");
    expect(addBusinessMonths("2026-12", 1)).toBe("2027-01");
  });

  it("returns inclusive business month ranges", () => {
    expect(getBusinessMonthRange("2026-02")).toEqual({
      month: "2026-02",
      startDate: "2026-02-01",
      endDate: "2026-02-28"
    });
    expect(getBusinessMonthRange("2024-02").endDate).toBe("2024-02-29");
    expect(isBusinessMonth("2026-13")).toBe(false);
    expect(() => getBusinessMonthRange("2026-13")).toThrow(
      "Business month must use YYYY-MM"
    );
  });

  it("returns numeric values for supported work units", () => {
    expect(getWorkUnitValue(WorkUnit.HALF_DAY)).toBe(0.5);
    expect(getWorkUnitValue(WorkUnit.FULL_DAY)).toBe(1);
    expect(getWorkUnitValue(WorkUnit.OVERTIME_HALF_DAY)).toBe(0.5);
  });

  it("returns display labels for supported work units", () => {
    expect(getWorkUnitLabel(WorkUnit.HALF_DAY)).toBe("半天");
    expect(getWorkUnitLabel(WorkUnit.FULL_DAY)).toBe("一天");
    expect(getWorkUnitLabel(WorkUnit.OVERTIME_HALF_DAY)).toBe("加班半天");
  });

  it("summarizes normal and overtime work units separately", () => {
    const summary = summarizeWorkUnits([
      { workUnit: WorkUnit.HALF_DAY },
      { workUnit: WorkUnit.FULL_DAY },
      { workUnit: WorkUnit.OVERTIME_HALF_DAY },
      { workUnit: WorkUnit.OVERTIME_HALF_DAY }
    ]);

    expect(summary.totalEntries).toBe(4);
    expect(summary.totalValue).toBe(2.5);
    expect(summary.normalValue).toBe(1.5);
    expect(summary.overtimeValue).toBe(1);
    expect(summary.byUnit[WorkUnit.HALF_DAY]).toEqual({ count: 1, value: 0.5 });
    expect(summary.byUnit[WorkUnit.FULL_DAY]).toEqual({ count: 1, value: 1 });
    expect(summary.byUnit[WorkUnit.OVERTIME_HALF_DAY]).toEqual({
      count: 2,
      value: 1
    });
  });

  it("returns an empty summary for no work logs", () => {
    const summary = summarizeWorkUnits([]);

    expect(summary.totalEntries).toBe(0);
    expect(summary.totalValue).toBe(0);
    expect(summary.normalValue).toBe(0);
    expect(summary.overtimeValue).toBe(0);
  });
});
