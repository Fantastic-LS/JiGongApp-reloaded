import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { canExportAllData } from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";
import { workLogService } from "@/features/work-log/workLogService";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageContainer
} from "@/shared/ui";

import { exportService } from "../exportService";
import type { ExportScope, WorkLogExportOptions, WorkLogExportResult } from "../types";

function getInitialParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function getPreviewLines(content: string): string {
  return content.replace(/^\uFEFF/, "").split(/\r?\n/).slice(0, 6).join("\n");
}

export function ExportScreen() {
  const params = useLocalSearchParams<{
    workerId?: string;
    startDate?: string;
    endDate?: string;
  }>();
  const companyAccess = useCompanyAccess();
  const [scope, setScope] = useState<ExportScope>(
    getInitialParam(params.workerId) ? "SINGLE_WORKER" : "ALL_WORKERS"
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState(
    getInitialParam(params.workerId)
  );
  const [startDate, setStartDate] = useState(getInitialParam(params.startDate));
  const [endDate, setEndDate] = useState(getInitialParam(params.endDate));
  const [workers, setWorkers] = useState<LocalWorker[]>([]);
  const [result, setResult] = useState<WorkLogExportResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const exportContext = useMemo<WorkerMutationContext | null>(() => {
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

  const canExportAll = exportContext ? canExportAllData(exportContext.role) : false;

  const loadWorkers = useCallback(async () => {
    if (!exportContext) {
      setWorkers([]);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      setWorkers(await workLogService.listVisibleWorkers(exportContext));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "工人列表加载失败");
    } finally {
      setIsLoading(false);
    }
  }, [exportContext]);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  useEffect(() => {
    const queryWorkerId = getInitialParam(params.workerId);

    if (queryWorkerId) {
      setScope("SINGLE_WORKER");
      setSelectedWorkerId(queryWorkerId);
    }
  }, [params.workerId]);

  const generateExport = useCallback(async () => {
    if (!exportContext) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setResult(null);

    try {
      const options: WorkLogExportOptions = { scope };

      if (scope === "SINGLE_WORKER") {
        options.workerId = selectedWorkerId;
      }

      if (startDate.trim()) {
        options.startDate = startDate;
      }

      if (endDate.trim()) {
        options.endDate = endDate;
      }

      setResult(
        await exportService.exportWorkLogs(exportContext, companyAccess.members, options)
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "导出失败");
    } finally {
      setIsLoading(false);
    }
  }, [
    companyAccess.members,
    endDate,
    exportContext,
    scope,
    selectedWorkerId,
    startDate
  ]);

  const shareExport = useCallback(async () => {
    if (!result) {
      return;
    }

    await Share.share({
      title: result.fileName,
      message: `文件名：${result.fileName}\n\n${result.content}`
    });
  }, [result]);

  if (companyAccess.status === "loading") {
    return (
      <LoadingState
        title="正在加载公司权限"
        message="导出功能需要当前公司和成员角色上下文。"
      />
    );
  }

  if (companyAccess.status === "error") {
    return (
      <PageContainer title="Excel 导出" subtitle="无法读取当前公司协作上下文。">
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

  if (!companyAccess.company || !companyAccess.currentMember || !exportContext) {
    return (
      <PageContainer title="Excel 导出" subtitle="需要先登录并加入公司后才能导出。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再导出业务数据。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Export"
      title="Excel 导出"
      subtitle="生成 Excel 可打开的 UTF-8 CSV，导出内容只包含当前角色有权查看的数据。"
    >
      {errorMessage ? (
        <ErrorState
          title="导出未完成"
          message={errorMessage}
          actionLabel="重新加载工人"
          onAction={() => {
            void loadWorkers();
          }}
        />
      ) : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>导出范围</Text>
        <View style={styles.chips}>
          <ScopeChip
            active={scope === "ALL_WORKERS"}
            disabled={!canExportAll}
            label="全部工人"
            onPress={() => setScope("ALL_WORKERS")}
          />
          <ScopeChip
            active={scope === "SINGLE_WORKER"}
            label="单个工人"
            onPress={() => setScope("SINGLE_WORKER")}
          />
        </View>
        {!canExportAll ? (
          <Text style={styles.metaText}>当前角色不能导出全部工人数据。</Text>
        ) : null}

        {scope === "SINGLE_WORKER" ? (
          <View style={styles.workerList}>
            {workers.length === 0 ? (
              <EmptyState
                title="暂无可导出工人"
                message="没有当前角色可见的工人，或本地工人数据尚未同步。"
              />
            ) : (
              workers.map((worker) => (
                <Pressable
                  accessibilityRole="button"
                  key={worker.id}
                  onPress={() => setSelectedWorkerId(worker.id)}
                  style={[
                    styles.workerCard,
                    selectedWorkerId === worker.id ? styles.selectedCard : null
                  ]}
                >
                  <Text style={styles.workerName}>{worker.name}</Text>
                  <Text style={styles.metaText}>
                    {worker.phone ? `手机号 ${worker.phone}` : "未填写手机号"}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        ) : null}
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>日期范围</Text>
        <FormField
          label="开始日期"
          placeholder="YYYY-MM-DD，可留空"
          value={startDate}
          onChangeText={setStartDate}
        />
        <FormField
          label="结束日期"
          placeholder="YYYY-MM-DD，可留空"
          value={endDate}
          onChangeText={setEndDate}
          helperText="导出按包含式日期范围过滤；文件名会包含当前日期范围。"
        />
        <Pressable
          accessibilityRole="button"
          disabled={isLoading}
          onPress={() => void generateExport()}
          style={[styles.primaryButton, isLoading ? styles.disabledButton : null]}
        >
          <Text style={styles.primaryButtonText}>生成导出文件</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <LoadingState title="正在导出" message="正在读取本地记工并生成 CSV 内容。" />
      ) : null}

      {result ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>导出结果</Text>
          <Text style={styles.fileName}>{result.fileName}</Text>
          <Text style={styles.metaText}>
            格式：{result.mimeType}，数据行数：{result.rowCount}
          </Text>
          {result.rowCount === 0 ? (
            <EmptyState
              title="没有可导出的记工记录"
              message="当前范围没有符合权限和日期条件的记工记录，导出文件仅包含表头。"
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => void shareExport()}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>分享 CSV 内容</Text>
          </Pressable>
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>预览</Text>
            <Text style={styles.previewText}>{getPreviewLines(result.content)}</Text>
          </View>
        </View>
      ) : null}
    </PageContainer>
  );
}

function ScopeChip({
  active,
  disabled = false,
  label,
  onPress
}: {
  active: boolean;
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        active ? styles.chipActive : null,
        disabled ? styles.disabledButton : null
      ]}
    >
      <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  chipActive: {
    backgroundColor: colors.cardStrong,
    borderColor: colors.cardStrong
  },
  chipText: {
    color: colors.text,
    fontWeight: "800"
  },
  chipTextActive: {
    color: colors.white
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  disabledButton: {
    opacity: 0.55
  },
  fileName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 22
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
    gap: spacing.md,
    padding: spacing.lg
  },
  previewBox: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  previewText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 18
  },
  previewTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900"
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
  selectedCard: {
    borderColor: colors.accent,
    borderWidth: 2
  },
  workerCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  workerList: {
    gap: spacing.sm
  },
  workerName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  }
});
