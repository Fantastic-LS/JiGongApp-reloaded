import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import { colors, radii, spacing } from "@/shared/constants/theme";
import { EmptyState, ErrorState, LoadingState, PageContainer } from "@/shared/ui";

import { useSyncStatus } from "../SyncContext";

function formatDateTime(value: string | null): string {
  if (!value) {
    return "尚未完成同步";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function StatCard({
  label,
  tone = "normal",
  value
}: {
  label: string;
  tone?: "normal" | "danger" | "success";
  value: number | string;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text
        style={[
          styles.statValue,
          tone === "danger" ? styles.dangerText : null,
          tone === "success" ? styles.successText : null
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

export function SyncStatusScreen() {
  const auth = useAuthSession();
  const companyAccess = useCompanyAccess();
  const sync = useSyncStatus();
  const [manualMessage, setManualMessage] = useState<string | null>(null);

  const runManualSync = useCallback(async () => {
    setManualMessage(null);
    const result = await sync.syncNow("manual");

    if (result) {
      setManualMessage(
        `已推送 ${result.pushedCount} 条，拉取工人 ${result.pulledWorkers} 条、记工 ${result.pulledWorkLogs} 条。`
      );
    }
  }, [sync]);

  if (auth.status === "checking" || companyAccess.status === "loading") {
    return (
      <LoadingState
        title="正在读取同步上下文"
        message="需要登录状态、公司成员身份和本地队列信息。"
      />
    );
  }

  if (auth.status !== "authenticated") {
    return (
      <PageContainer
        eyebrow="Sync"
        title="同步状态"
        subtitle="登录后才会执行云端同步；离线记工仍会先保存到本地。"
      >
        <EmptyState title="尚未登录" message="请先登录账号，再查看同步队列和手动同步。" />
      </PageContainer>
    );
  }

  if (companyAccess.status === "error") {
    return (
      <PageContainer title="同步状态" subtitle="无法读取当前公司成员上下文。">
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

  if (!companyAccess.company || !companyAccess.currentMember) {
    return (
      <PageContainer
        eyebrow="Sync"
        title="同步状态"
        subtitle="需要先创建或加入公司，才会同步公司业务数据。"
      >
        <EmptyState
          title="暂无公司"
          message="当前账号还没有公司成员身份，本地业务数据不会被推送到云端。"
        />
      </PageContainer>
    );
  }

  const summary = sync.summary;
  const pendingCount = summary?.pendingCount ?? 0;
  const failedCount = summary?.failedCount ?? 0;
  const conflictCount = summary?.conflictCount ?? 0;
  const isSyncing = sync.state === "syncing";

  return (
    <PageContainer
      eyebrow="Sync"
      title="同步状态"
      subtitle="本地优先保存；同步失败或冲突会保留在队列中，不会静默覆盖云端或本地数据。"
    >
      {sync.errorMessage ? (
        <ErrorState title="最近一次同步失败" message={sync.errorMessage} />
      ) : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>当前范围</Text>
        <Text style={styles.metaText}>公司：{companyAccess.company.name}</Text>
        <Text style={styles.metaText}>
          成员：{companyAccess.currentMember.id} · 角色：
          {companyAccess.currentMember.role}
        </Text>
        <Text style={styles.metaText}>
          最近成功同步：{formatDateTime(summary?.lastSuccessfulSyncAt ?? null)}
        </Text>
      </View>

      <View style={styles.statsGrid}>
        <StatCard label="待同步" value={pendingCount} />
        <StatCard
          label="失败"
          tone={failedCount > 0 ? "danger" : "success"}
          value={failedCount}
        />
        <StatCard
          label="冲突"
          tone={conflictCount > 0 ? "danger" : "success"}
          value={conflictCount}
        />
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>同步触发</Text>
        <Text style={styles.metaText}>
          已接入登录后同步、本地变更后同步、应用回到前台同步和手动同步。离线时保存不会被阻塞，队列会标记为失败并在下次同步重试。
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isSyncing}
          onPress={() => {
            void runManualSync();
          }}
          style={[styles.primaryButton, isSyncing ? styles.disabledButton : null]}
        >
          <Text style={styles.primaryButtonText}>
            {isSyncing ? "同步中..." : "手动同步"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={isSyncing}
          onPress={() => {
            void sync.refreshSummary();
          }}
          style={[styles.secondaryButton, isSyncing ? styles.disabledButton : null]}
        >
          <Text style={styles.secondaryButtonText}>刷新本地队列状态</Text>
        </Pressable>
      </View>

      {manualMessage ? (
        <View style={styles.successPanel}>
          <Text style={styles.successText}>{manualMessage}</Text>
        </View>
      ) : null}

      {conflictCount > 0 ? (
        <View style={styles.warningPanel}>
          <Text style={styles.warningTitle}>存在同步冲突</Text>
          <Text style={styles.warningText}>
            冲突记录已写入本地 sync_conflicts，并把对应业务记录标记为 CONFLICT。本阶段只暴露状态，不做自动合并或覆盖。
          </Text>
        </View>
      ) : null}

      {isSyncing ? (
        <LoadingState
          title="正在同步"
          message="正在按本地队列顺序推送变更，并拉取当前成员可见的云端数据。"
        />
      ) : null}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  dangerText: {
    color: colors.danger
  },
  disabledButton: {
    opacity: 0.55
  },
  metaText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  panel: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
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
    borderRadius: radii.md,
    borderWidth: 1,
    flex: 1,
    gap: spacing.xs,
    minWidth: 96,
    padding: spacing.md
  },
  statLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "800"
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  statValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "900"
  },
  successPanel: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.success,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md
  },
  successText: {
    color: colors.success,
    fontWeight: "900"
  },
  warningPanel: {
    backgroundColor: colors.card,
    borderColor: colors.danger,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  warningText: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20
  },
  warningTitle: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: "900"
  }
});
