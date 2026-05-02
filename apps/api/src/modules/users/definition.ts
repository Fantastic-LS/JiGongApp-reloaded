import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const usersModuleDefinition = {
  name: "users",
  path: "users",
  description: "用户资料、账号状态和用户级查询模块。",
  status: "shell"
} satisfies ApiModuleDefinition;
