import { Role, type Role as RoleValue } from "@worklog/shared";

export type MockAuthState = {
  status: "authenticated" | "anonymous";
  role: RoleValue;
  currentMemberId: string;
  companyName: string;
  lastSyncLabel: string;
};

export const mockAuthState: MockAuthState = {
  status: "authenticated",
  role: Role.MAIN_BOSS,
  currentMemberId: "mock-main-boss-member",
  companyName: "示例施工队",
  lastSyncLabel: "尚未接入真实同步"
};

export function getInitialRoute(authState: MockAuthState): "/auth" | "/dashboard" {
  return authState.status === "authenticated" ? "/dashboard" : "/auth";
}
