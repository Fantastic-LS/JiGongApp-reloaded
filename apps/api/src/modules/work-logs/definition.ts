import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const workLogsModuleDefinition = {
  name: "work-logs",
  path: "work-logs",
  description:
    "Role-scoped single and batch work logging, historical correction, audit events, and duplicate protection module.",
  status: "implemented"
} satisfies ApiModuleDefinition;
