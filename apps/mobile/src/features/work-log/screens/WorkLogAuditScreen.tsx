import { useCallback, useMemo, useState } from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { WorkerMutationContext } from "@/features/worker/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import { EmptyState, ErrorState, LoadingState, PageContainer } from "@/shared/ui";

import type { LocalWorkLogAuditEvent, LocalWorkLogAuditListItem } from "../types";
import { workLogService } from "../workLogService";

function formatAuditValue(value: LocalWorkLogAuditEvent["beforeValue"]): string {
  if (!value) {
    return "无";
  }

  return `${value.workDate} · ${value.workUnit}${value.remark ? ` · ${value.remark}` : ""}`;
}

function operationLabel(operationType: LocalWorkLogAuditEvent["operationType"]): string {
  if (operationType === "CREATE") {
    return "创建";
  }
  if (operationType === "UPDATE") {
    return "修改";
  }
  return "删除";
}

export function WorkLogAuditScreen() {
  const params = useLocalSearchParams<{ workerId?: string }>();
  const companyAccess = useCompanyAccess();
  const [events, setEvents] = useState<LocalWorkLogAuditListItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const context = useMemo<WorkerMutationContext | null>(() => {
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

  const loadEvents = useCallback(async () => {
    if (!context) {
      setEvents([]);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const workerId = Array.isArray(params.workerId)
        ? params.workerId[0]
        : params.workerId;
      setEvents(await workLogService.listAuditEvents(context, workerId));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "审计记录读取失败");
    } finally {
      setIsLoading(false);
    }
  }, [context, params.workerId]);

  useFocusEffect(
    useCallback(() => {
      void loadEvents();
    }, [loadEvents])
  );

  if (companyAccess.status === "loading") {
    return <LoadingState title="正在加载审计记录" message="正在读取当前角色可见的记工审计事件。" />;
  }

  if (!context) {
    return (
      <PageContainer title="记工审计记录" subtitle="登录并加入公司后才能查看审计记录。">
        <EmptyState title="暂无公司上下文" message="创建公司或接受邀请后再查看记工审计记录。" />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Work Log Audit"
      title="记工审计记录"
      subtitle="本地离线可查；记录包含操作人、时间、目标工人、日期、前后值、操作类型和原因。"
    >
      {errorMessage ? (
        <ErrorState
          title="审计记录加载失败"
          message={errorMessage}
          actionLabel="重新加载"
          onAction={() => void loadEvents()}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={isLoading}
        onPress={() => void loadEvents()}
        style={[styles.refreshButton, isLoading ? styles.disabled : null]}
      >
        <Text style={styles.refreshText}>{isLoading ? "正在刷新…" : "刷新记录"}</Text>
      </Pressable>
      {events.length === 0 && !isLoading ? (
        <EmptyState title="暂无审计记录" message="新的记工、修改、删除和批量记工会在这里留下记录。" />
      ) : (
        events.map((event) => (
          <View key={event.id} style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.title}>
                {operationLabel(event.operationType)} · {event.workDate}
              </Text>
              {event.batchId ? <Text style={styles.badge}>批量</Text> : null}
            </View>
            <Text style={styles.meta}>
              目标工人：{event.targetWorkerName}（{event.targetWorkerId}）
            </Text>
            <Text style={styles.meta}>操作人：{event.operatorId}</Text>
            <Text style={styles.meta}>
              操作时间：{new Date(event.createdAt).toLocaleString()}
            </Text>
            <Text style={styles.value}>原值：{formatAuditValue(event.beforeValue)}</Text>
            <Text style={styles.value}>新值：{formatAuditValue(event.afterValue)}</Text>
            <Text style={styles.reason}>原因：{event.reason ?? "常规记工，未要求补记原因"}</Text>
          </View>
        ))
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.sm,
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg
  },
  disabled: {
    opacity: 0.6
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  meta: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  reason: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20
  },
  refreshButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    padding: spacing.md
  },
  refreshText: {
    color: colors.text,
    fontWeight: "900"
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  },
  value: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20
  }
});
