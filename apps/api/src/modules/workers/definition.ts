import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const workersModuleDefinition = {
  name: "workers",
  path: "workers",
  description: "Worker management, ownership, and role-scoped visibility module.",
  status: "implemented"
} satisfies ApiModuleDefinition;
