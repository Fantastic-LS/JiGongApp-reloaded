import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const authModuleDefinition = {
  name: "auth",
  path: "auth",
  description: "账号登录、注册、短信验证码、密码重置和会话安全模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
