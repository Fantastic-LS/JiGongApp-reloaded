import { Role, type Role as RoleValue } from "@worklog/shared";

export type AppSectionId =
  | "invitations"
  | "dashboard"
  | "workers"
  | "work-logs"
  | "summary"
  | "exports"
  | "backup"
  | "settings";

export type AppRoutePath =
  | "/invitations"
  | "/dashboard"
  | "/workers"
  | "/work-logs"
  | "/summary"
  | "/exports"
  | "/backup"
  | "/settings";

export type NavigationItem = {
  id: AppSectionId;
  href: AppRoutePath;
  title: string;
  eyebrow: string;
  description: string;
  allowedRoles: readonly RoleValue[];
  placeholderState: "empty" | "loading" | "error" | "confirm";
};

const allRoles = [Role.MAIN_BOSS, Role.DEPUTY_BOSS, Role.TEAM_LEADER] as const;
const bossRoles = [Role.MAIN_BOSS, Role.DEPUTY_BOSS] as const;

export const navigationItems: readonly NavigationItem[] = [
  {
    id: "dashboard",
    href: "/dashboard",
    title: "工作台",
    eyebrow: "Dashboard",
    description: "汇总今日记工、待同步和角色可见范围。",
    allowedRoles: [Role.MAIN_BOSS],
    placeholderState: "empty"
  },
  {
    id: "workers",
    href: "/workers",
    title: "工人管理",
    eyebrow: "Workers",
    description: "查看和维护工人资料，组长仅看到归属工人。",
    allowedRoles: allRoles,
    placeholderState: "empty"
  },
  {
    id: "work-logs",
    href: "/work-logs",
    title: "记工",
    eyebrow: "Work Logs",
    description: "单人记工、批量记工、历史补工、编辑与删除入口。",
    allowedRoles: allRoles,
    placeholderState: "loading"
  },
  {
    id: "summary",
    href: "/summary",
    title: "月度汇总",
    eyebrow: "Summary",
    description: "按月份查看工日统计，区分普通工和加班半天。",
    allowedRoles: allRoles,
    placeholderState: "empty"
  },
  {
    id: "exports",
    href: "/exports",
    title: "Excel 导出",
    eyebrow: "Exports",
    description: "按权限导出业务数据，组长不得导出全公司数据。",
    allowedRoles: bossRoles,
    placeholderState: "error"
  },
  {
    id: "backup",
    href: "/backup",
    title: "备份与恢复",
    eyebrow: "Backup",
    description: "完整备份和恢复入口，仅主老板可执行。",
    allowedRoles: allRoles,
    placeholderState: "confirm"
  },
  {
    id: "invitations",
    href: "/invitations",
    title: "成员邀请",
    eyebrow: "Invitations",
    description: "手机号邀请和邀请接受入口。",
    allowedRoles: allRoles,
    placeholderState: "empty"
  },
  {
    id: "settings",
    href: "/settings",
    title: "设置与同步",
    eyebrow: "Settings",
    description: "账号设置、同步状态、手动同步和安全退出。",
    allowedRoles: allRoles,
    placeholderState: "empty"
  }
];

export function getVisibleNavigationItems(role: RoleValue): readonly NavigationItem[] {
  return navigationItems.filter((item) => item.allowedRoles.includes(role));
}

export function getNavigationItem(sectionId: AppSectionId): NavigationItem {
  const item = navigationItems.find((candidate) => candidate.id === sectionId);

  if (!item) {
    throw new Error(`Unknown mobile section: ${sectionId}`);
  }

  return item;
}
