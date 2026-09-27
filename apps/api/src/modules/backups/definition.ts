import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const backupsModuleDefinition = {
  name: "backups",
  path: "backups",
  description: "完整备份、恢复预览、确认和恢复风险边界模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
