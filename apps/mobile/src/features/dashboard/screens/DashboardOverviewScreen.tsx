import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { WorkerMutationContext } from "@/features/worker/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import { EmptyState, ErrorState, LoadingState, PageContainer } from "@/shared/ui";

import { dashboardService } from "../dashboardService";
import type { DashboardOverview, DashboardRecentWorkLog } from "../types";

function formatWorkDays(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function getSyncLabel(syncStatus: DashboardRecentWorkLog["syncStatus"]): string {
  if (syncStatus === "PENDING") {
    return "待同步";
  }

  if (syncStatus === "FAILED") {
    return "同步失败";
  }

  if (syncStatus === "CONFLICT") {
    return "冲突待处理";
  }

  if (syncStatus === "LOCAL_ONLY") {
    return "仅本地";
  }

  return "已同步";
}

export function DashboardOverviewScreen() {
  const router = useRouter();
  const companyAccess = useCompanyAccess();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const dashboardContext = useMemo<WorkerMutationContext | null>(() => {
    if (!companyAccess.company || !companyAccess.currentMember) {
      return null;
    }

    return {
      companyId: companyAccess.company.id,
      currentUserId: companyAccess.currentMember.userId,
      currentMemberId: companyAccess.currentMember.id,
      role: companyAccess.currentMember.role
    };
  }, [companyAccess.company, companyAccess.currentMember]);

  const loadOverview = useCallback(async () => {
    if (!dashboardContext) {
      setOverview(null);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      setOverview(await dashboardService.getOverview(dashboardContext));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Dashboard 加载失败");
    } finally {
      setIsLoading(false);
    }
  }, [dashboardContext]);

  useFocusEffect(
    useCallback(() => {
      void loadOverview();
    }, [loadOverview])
  );

  if (companyAccess.status === "loading") {
    return (
      <LoadingState
        title="正在加载公司权限"
        message="Dashboard 需要当前公司、成员角色和本地数据上下文。"
      />
    );
  }

  if (companyAccess.status === "error") {
    return (
      <PageContainer title="工作台" subtitle="无法读取当前公司协作上下文。">
        <ErrorState
          title="公司上下文加载失败"
          message={companyAccess.errorMessage ?? "请检查登录状态后重试。"}
          actionLabel="重新加载"
          onAction={() => {
            void companyAccess.refreshCompanyAccess();
          }}
        />
      </PageContainer>
    );
  }

  if (!companyAccess.company || !companyAccess.currentMember || !dashboardContext) {
    return (
      <PageContainer title="工作台" subtitle="需要先登录并加入公司后才能查看业务汇总。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再查看 Dashboard。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Dashboard"
      title="今日工作台"
      subtitle="基于本地 SQLite 统计可见范围内的今日记工和最近记录，离线可用。"
    >
      {errorMessage ? (
        <ErrorState
          title="Dashboard 未加载"
          message={errorMessage}
          actionLabel="重新加载"
          onAction={() => {
            void loadOverview();
          }}
        />
      ) : null}

      {isLoading ? (
        <LoadingState title="正在汇总" message="正在读取本地工人和记工记录。" />
      ) : null}

      {overview ? (
        <>
          <View style={styles.scopeCard}>
            <Text style={styles.scopeLabel}>统计范围</Text>
            <Text style={styles.scopeTitle}>
              {companyAccess.currentMember.role === "TEAM_LEADER"
                ? "仅我的归属工人"
                : "全公司可见数据"}
            </Text>
            <Text style={styles.scopeText}>
              业务日期 {overview.businessDate}，当前可见工人 {overview.visibleWorkerCount} 人。
            </Text>
          </View>

          <View style={styles.statsGrid}>
            <StatCard
              label="今日已记工人数"
              value={`${overview.todayLoggedWorkerCount}`}
              helper="按去重工人数统计"
            />
            <StatCard
              label="今日总工日"
              value={formatWorkDays(overview.todayTotalWorkDays)}
              helper="半天按 0.5 计入"
            />
            <StatCard
              label="今日有备注记录"
              value={`${overview.todayRecordsWithRemarksCount}`}
              helper="用于现场异常和补充说明"
            />
          </View>

          <View style={styles.quickPanel}>
            <Text style={styles.sectionTitle}>快捷操作</Text>
            <View style={styles.quickActions}>
              <QuickActionButton
                label="单人记工"
                onPress={() => router.push("/work-logs")}
              />
              <QuickActionButton
                label="批量记工"
                onPress={() => router.push("/work-logs")}
              />
              <QuickActionButton
                label="月度汇总"
                onPress={() => router.push("/summary")}
              />
            </View>
          </View>

          <View style={styles.panel}>
            <View style={styles.headerRow}>
              <Text style={styles.sectionTitle}>最近记工</Text>
              <Text style={styles.metaText}>最多显示 8 条</Text>
            </View>
            {overview.recentWorkLogs.length === 0 ? (
              <EmptyState
                title="暂无记工记录"
                message="完成单人记工或批量记工后，最近记录会显示在这里。"
              />
            ) : (
              overview.recentWorkLogs.map((workLog) => (
                <RecentWorkLogCard key={workLog.id} workLog={workLog} />
              ))
            )}
          </View>
        </>
      ) : !isLoading && !errorMessage ? (
        <EmptyState title="暂无 Dashboard 数据" message="当前没有可统计的本地数据。" />
      ) : null}
    </PageContainer>
  );
}

function StatCard({
  helper,
  label,
  value
}: {
  helper: string;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statHelper}>{helper}</Text>
    </View>
  );
}

function QuickActionButton({
  label,
  onPress
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.quickButton}>
      <Text style={styles.quickButtonText}>{label}</Text>
    </Pressable>
  );
}

function RecentWorkLogCard({ workLog }: { workLog: DashboardRecentWorkLog }) {
  return (
    <View style={styles.recordCard}>
      <View style={styles.headerRow}>
        <View style={styles.recordTitleGroup}>
          <Text style={styles.workerName}>{workLog.workerName}</Text>
          <Text style={styles.metaText}>
            {workLog.workerPhone ? `手机号 ${workLog.workerPhone}` : "未填写手机号"}
          </Text>
        </View>
        <Text style={styles.syncBadge}>{getSyncLabel(workLog.syncStatus)}</Text>
      </View>
      <Text style={styles.workDate}>{workLog.workDate}</Text>
      <Text style={styles.metaText}>
        {workLog.workUnitLabel}，计 {formatWorkDays(workLog.workUnitValue)} 工日
      </Text>
      {workLog.remark ? <Text style={styles.remark}>{workLog.remark}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  metaText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  panel: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  quickActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  quickButton: {
    alignItems: "center",
    backgroundColor: colors.cardStrong,
    borderRadius: radii.sm,
    minWidth: "30%",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  quickButtonText: {
    color: colors.white,
    fontWeight: "900"
  },
  quickPanel: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  recordCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  recordTitleGroup: {
    flex: 1,
    gap: spacing.xs
  },
  remark: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20
  },
  scopeCard: {
    backgroundColor: colors.cardStrong,
    borderRadius: radii.lg,
    gap: spacing.xs,
    padding: spacing.lg
  },
  scopeLabel: {
    color: colors.accentSoft,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.1,
    textTransform: "uppercase"
  },
  scopeText: {
    color: "#d7ccb7",
    fontSize: 14,
    lineHeight: 20
  },
  scopeTitle: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900"
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  statCard: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
    width: "100%"
  },
  statHelper: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18
  },
  statLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "800"
  },
  statValue: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1
  },
  statsGrid: {
    gap: spacing.sm
  },
  syncBadge: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.sm,
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs
  },
  workDate: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  },
  workerName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  }
});
