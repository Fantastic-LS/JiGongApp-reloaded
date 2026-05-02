import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Role } from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  type AppSectionId,
  getNavigationItem,
  getVisibleNavigationItems
} from "@/shared/constants/navigation";
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  NavigationCard,
  PageContainer
} from "@/shared/ui";

type SectionPlaceholderScreenProps = {
  sectionId: AppSectionId;
};

export function SectionPlaceholderScreen({ sectionId }: SectionPlaceholderScreenProps) {
  const current = getNavigationItem(sectionId);
  const companyAccess = useCompanyAccess();
  const currentRole = companyAccess.currentMember?.role ?? Role.TEAM_LEADER;
  const visibleItems = getVisibleNavigationItems(currentRole);

  return (
    <PageContainer
      eyebrow={current.eyebrow}
      subtitle={current.description}
      title={current.title}
    >
      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>当前公司身份</Text>
        <Text style={styles.statusTitle}>
          {companyAccess.company?.name ?? "尚未加入公司"}
        </Text>
        <Text style={styles.statusText}>
          角色：{companyAccess.currentMember?.role ?? "无公司角色"} · 成员：
          {companyAccess.currentMember?.id ?? "未加入"}
        </Text>
        <Text style={styles.statusText}>
          权限来源：移动端只做入口隐藏和预校验，最终以 API 权限校验为准。
        </Text>
      </View>

      {current.placeholderState === "loading" ? (
        <LoadingState message="后续接入本地 SQLite repository 后展示记工列表。" />
      ) : null}
      {current.placeholderState === "empty" ? (
        <EmptyState
          message="当前只建立页面壳和导航入口，业务数据会由 feature service 提供。"
          title="暂无业务数据"
        />
      ) : null}
      {current.placeholderState === "error" ? (
        <ErrorState
          actionLabel="等待权限服务"
          message="导出需要服务端权限校验和本地数据范围判断，当前只展示入口。"
          title="导出权限尚未接入"
        />
      ) : null}
      {current.placeholderState === "confirm" ? (
        <View>
          <EmptyState
            message="恢复前必须展示预览、覆盖范围、同步影响和二次确认。"
            title="备份恢复确认流程占位"
          />
          <ConfirmationDialog
            confirmLabel="确认恢复"
            message="真实恢复逻辑接入前，该弹窗不会自动打开。"
            onCancel={() => undefined}
            onConfirm={() => undefined}
            title="恢复备份"
            visible={false}
          />
        </View>
      ) : null}

      <View style={styles.navBlock}>
        <Text style={styles.navTitle}>当前角色可见导航</Text>
        {sectionId === "settings" ? (
          <Link href="/settings/account" style={styles.accountLink}>
            查看账号状态 / 修改密码 / 退出登录
          </Link>
        ) : null}
        <View style={styles.navList}>
          {visibleItems.map((item) => (
            <NavigationCard active={item.id === sectionId} item={item} key={item.id} />
          ))}
        </View>
      </View>
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  navBlock: {
    gap: spacing.md
  },
  accountLink: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "900"
  },
  navList: {
    gap: spacing.sm
  },
  navTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  statusCard: {
    backgroundColor: colors.accentSoft,
    borderColor: "#d9aa89",
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg
  },
  statusLabel: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase"
  },
  statusText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  statusTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  }
});
