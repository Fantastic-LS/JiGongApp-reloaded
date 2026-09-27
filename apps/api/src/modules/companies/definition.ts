import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const companiesModuleDefinition = {
  name: "companies",
  path: "companies",
  description: "单公司协作上下文、公司创建和公司资料模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
