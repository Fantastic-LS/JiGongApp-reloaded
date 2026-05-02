import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const syncModuleDefinition = {
  name: "sync",
  path: "sync",
  description: "云同步、幂等推送、增量拉取和冲突识别模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
