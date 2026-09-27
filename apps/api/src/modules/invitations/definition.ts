import type { ApiModuleDefinition } from "../_shared/moduleTypes.js";

export const invitationsModuleDefinition = {
  name: "invitations",
  path: "invitations",
  description: "手机号邀请、邀请接受、过期和取消状态模块。",
  status: "implemented"
} satisfies ApiModuleDefinition;
