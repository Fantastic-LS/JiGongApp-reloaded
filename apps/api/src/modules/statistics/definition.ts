import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const statisticsModuleDefinition = {
  name: "statistics",
  path: "statistics",
  description: "Dashboard、工人详情统计和月度汇总查询模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
