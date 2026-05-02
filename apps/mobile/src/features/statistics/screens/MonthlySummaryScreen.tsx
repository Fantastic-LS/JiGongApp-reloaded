import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  addBusinessMonths,
  formatBusinessMonth,
  isBusinessMonth
} from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { WorkerMutationContext } from "@/features/worker/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageContainer
} from "@/shared/ui";

import { monthlySummaryService } from "../monthlySummaryService";
import type { MonthlySummary, MonthlySummaryWorkerRow } from "../types";

function formatWorkDays(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }

  return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function MonthlySummaryScreen() {
  const companyAccess = useCompanyAccess();
  const [selectedMonth, setSelectedMonth] = useState(formatBusinessMonth());
  const [monthInput, setMonthInput] = useState(selectedMonth);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const summaryContext = useMemo<WorkerMutationContext | null>(() => {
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

  const loadSummary = useCallback(
    async (month: string) => {
      if (!summaryContext) {
        setSummary(null);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        setSummary(await monthlySummaryService.getMonthlySummary(summaryContext, month));
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "月度汇总加载失败");
      } finally {
        setIsLoading(false);
      }
    },
    [summaryContext]
  );

  useEffect(() => {
    void loadSummary(selectedMonth);
  }, [loadSummary, selectedMonth]);

  const applyMonthInput = useCallback(() => {
    const nextMonth = monthInput.trim();

    if (!isBusinessMonth(nextMonth)) {
      setErrorMessage("月份必须使用 YYYY-MM，例如 2026-05。");
      return;
    }

    setSelectedMonth(nextMonth);
    setMonthInput(nextMonth);
  }, [monthInput]);

  const switchMonth = useCallback(
    (offset: number) => {
      const nextMonth = addBusinessMonths(selectedMonth, offset);
      setSelectedMonth(nextMonth);
      setMonthInput(nextMonth);
    },
    [selectedMonth]
  );

  if (companyAccess.status === "loading") {
    return (
      <LoadingState
        title="正在加载公司权限"
        message="月度汇总需要当前公司、成员角色和本地数据上下文。"
      />
    );
  }

  if (companyAccess.status === "error") {
    return (
      <PageContainer title="月度汇总" subtitle="无法读取当前公司协作上下文。">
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

  if (!companyAccess.company || !companyAccess.currentMember || !summaryContext) {
    return (
      <PageContainer title="月度汇总" subtitle="需要先登录并加入公司后才能查看汇总。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再查看月度汇总。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Monthly Summary"
      title="月度汇总"
      subtitle="按本地 SQLite 统计当前角色可见工人的月度工日和记录数，不包含工资结算。"
    >
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>选择月份</Text>
        <View style={styles.monthActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => switchMonth(-1)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>上一月</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => switchMonth(1)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>下一月</Text>
          </Pressable>
        </View>
        <FormField
          label="月份"
          placeholder="YYYY-MM"
          value={monthInput}
          onChangeText={setMonthInput}
          helperText="月份按本地日历解释，统计范围为该月第一天到最后一天。"
        />
        <Pressable
          accessibilityRole="button"
          onPress={applyMonthInput}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>查看该月</Text>
        </Pressable>
      </View>

      {errorMessage ? (
        <ErrorState
          title="月度汇总未加载"
          message={errorMessage}
          actionLabel="重新加载"
          onAction={() => {
            void loadSummary(selectedMonth);
          }}
        />
      ) : null}

      {isLoading ? (
        <LoadingState title="正在汇总" message="正在读取本地工人和本月记工记录。" />
      ) : null}

      {summary ? (
        <>
          <View style={styles.scopeCard}>
            <Text style={styles.scopeLabel}>统计范围</Text>
            <Text style={styles.scopeTitle}>{summary.month}</Text>
            <Text style={styles.scopeText}>
              {summary.startDate} 至 {summary.endDate}，当前可见工人{" "}
              {summary.visibleWorkerCount} 人。
            </Text>
            <Text style={styles.scopeText}>
              {companyAccess.currentMember.role === "TEAM_LEADER"
                ? "组长仅统计自己归属工人。"
                : "老板和副老板统计全公司可见工人。"}
            </Text>
          </View>

          <View style={styles.statsGrid}>
            <StatCard label="本月总工日" value={formatWorkDays(summary.totalWorkDays)} />
            <StatCard label="本月记录数" value={`${summary.totalRecordCount}`} />
            <StatCard
              label="有记录工人"
              value={`${summary.workersWithRecordsCount}`}
            />
          </View>

          <View style={styles.panel}>
            <View style={styles.headerRow}>
              <Text style={styles.sectionTitle}>工人月度明细</Text>
              <Text style={styles.metaText}>列出全部可见工人</Text>
            </View>
            {summary.visibleWorkerCount === 0 ? (
              <EmptyState
                title="暂无可见工人"
                message="请先在工人管理中新增工人；组长只能看到归属自己的工人。"
              />
            ) : summary.totalRecordCount === 0 ? (
              <EmptyState
                title="本月暂无记工"
                message="当前月份没有可见记工记录，下面仍列出可见工人的 0 工日明细。"
              />
            ) : null}
            {summary.rows.map((row) => (
              <WorkerMonthlyRow key={row.workerId} row={row} />
            ))}
          </View>
        </>
      ) : !isLoading && !errorMessage ? (
        <EmptyState title="暂无月度汇总" message="选择月份后会显示本地统计结果。" />
      ) : null}
    </PageContainer>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.metaText}>{label}</Text>
    </View>
  );
}

function WorkerMonthlyRow({ row }: { row: MonthlySummaryWorkerRow }) {
  return (
    <View style={styles.workerRow}>
      <View style={styles.workerCopy}>
        <Text style={styles.workerName}>{row.workerName}</Text>
        <Text style={styles.metaText}>
          {row.workerPhone ? `手机号 ${row.workerPhone}` : "未填写手机号"}
        </Text>
      </View>
      <View style={styles.workerStats}>
        <Text style={styles.workerStatValue}>{formatWorkDays(row.totalWorkDays)}</Text>
        <Text style={styles.workerStatLabel}>工日</Text>
      </View>
      <View style={styles.workerStats}>
        <Text style={styles.workerStatValue}>{row.recordCount}</Text>
        <Text style={styles.workerStatLabel}>记录</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  metaText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  monthActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  panel: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  primaryButtonText: {
    color: colors.white,
    fontWeight: "900"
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
    fontSize: 26,
    fontWeight: "900"
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  secondaryButtonText: {
    color: colors.text,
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
    flex: 1,
    gap: spacing.xs,
    minWidth: 120,
    padding: spacing.lg
  },
  statValue: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "900"
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  workerCopy: {
    flex: 1,
    gap: spacing.xs
  },
  workerName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  },
  workerRow: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md
  },
  workerStatLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800"
  },
  workerStatValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center"
  },
  workerStats: {
    alignItems: "center",
    minWidth: 54
  }
});
