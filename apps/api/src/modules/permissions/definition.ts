import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const permissionsModuleDefinition = {
  name: "permissions",
  path: "permissions",
  description: "集中权限校验和角色能力查询模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
