import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const workLogsModuleDefinition = {
  name: "work-logs",
  path: "work-logs",
  description:
    "Single-worker work logging, historical entry, edit, delete, and duplicate protection module.",
  status: "implemented"
} satisfies ApiModuleDefinition;
