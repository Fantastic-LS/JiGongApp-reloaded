import { useCallback, useMemo, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { canPerformFullBackupRestore } from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageContainer
} from "@/shared/ui";

import { backupService } from "../backupService";
import type {
  BackupCompanyMemberSnapshot,
  BackupContext,
  BackupPreview,
  LocalBackupExportResult,
  ParsedBackupResult,
  RestoreResult
} from "../types";

function previewSummary(preview: BackupPreview): string {
  return [
    `公司：${preview.companyName}`,
    `工人：${preview.workerCount}，记工：${preview.workLogCount}，审计事件：${preview.workLogAuditEventCount}`,
    `同步队列：${preview.syncOperationCount}，待处理：${preview.pendingSyncOperationCount}`,
    `日期范围：${preview.earliestWorkDate ?? "无"} 至 ${preview.latestWorkDate ?? "无"}`
  ].join("\n");
}

function jsonPreview(content: string): string {
  return content.split(/\r?\n/).slice(0, 14).join("\n");
}

export function BackupRestoreScreen() {
  const companyAccess = useCompanyAccess();
  const [exportResult, setExportResult] = useState<LocalBackupExportResult | null>(
    null
  );
  const [restoreContent, setRestoreContent] = useState("");
  const [parsedBackup, setParsedBackup] = useState<ParsedBackupResult | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const backupContext = useMemo<BackupContext | null>(() => {
    if (!companyAccess.company || !companyAccess.currentMember) {
      return null;
    }

    return {
      companyId: companyAccess.company.id,
      companyName: companyAccess.company.name,
      currentUserId: companyAccess.currentMember.userId,
      currentMemberId: companyAccess.currentMember.id,
      role: companyAccess.currentMember.role
    };
  }, [companyAccess.company, companyAccess.currentMember]);

  const memberSnapshots = useMemo<BackupCompanyMemberSnapshot[]>(
    () =>
      companyAccess.members.map((member) => ({
        id: member.id,
        companyId: member.companyId,
        userId: member.userId,
        phone: member.phone,
        role: member.role,
        joinedAt: member.joinedAt
      })),
    [companyAccess.members]
  );

  const canBackupRestore = backupContext
    ? canPerformFullBackupRestore(backupContext.role)
    : false;

  const exportBackup = useCallback(async () => {
    if (!backupContext) {
      return;
    }

    setIsWorking(true);
    setErrorMessage(null);
    setRestoreResult(null);

    try {
      setExportResult(
        await backupService.exportLocalBackup(backupContext, memberSnapshots)
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "备份导出失败");
    } finally {
      setIsWorking(false);
    }
  }, [backupContext, memberSnapshots]);

  const shareBackup = useCallback(async () => {
    if (!exportResult) {
      return;
    }

    await Share.share({
      title: exportResult.fileName,
      message: `文件名：${exportResult.fileName}\n\n${exportResult.content}`
    });
  }, [exportResult]);

  const parseRestoreContent = useCallback(() => {
    setErrorMessage(null);
    setRestoreResult(null);

    try {
      setParsedBackup(backupService.parseBackupContent(restoreContent));
    } catch (error) {
      setParsedBackup(null);
      setErrorMessage(error instanceof Error ? error.message : "备份解析失败");
    }
  }, [restoreContent]);

  const restoreBackup = useCallback(async () => {
    if (!backupContext || !parsedBackup) {
      return;
    }

    setConfirmVisible(false);
    setIsWorking(true);
    setErrorMessage(null);

    try {
      setRestoreResult(
        await backupService.restoreLocalBackup(backupContext, parsedBackup.backup)
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "备份恢复失败");
    } finally {
      setIsWorking(false);
    }
  }, [backupContext, parsedBackup]);

  if (companyAccess.status === "loading") {
    return (
      <LoadingState
        title="正在加载公司权限"
        message="备份与恢复需要当前公司和成员角色上下文。"
      />
    );
  }

  if (companyAccess.status === "error") {
    return (
      <PageContainer title="备份与恢复" subtitle="无法读取当前公司协作上下文。">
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

  if (!companyAccess.company || !companyAccess.currentMember || !backupContext) {
    return (
      <PageContainer title="备份与恢复" subtitle="需要先登录并加入公司后才能备份。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再执行完整本地备份。"
        />
      </PageContainer>
    );
  }

  if (!canBackupRestore) {
    return (
      <PageContainer
        eyebrow="Backup"
        title="备份与恢复"
        subtitle="完整备份和恢复只允许主老板执行，避免组长或普通协作角色覆盖本地业务库。"
      >
        <EmptyState
          title="当前角色无权操作"
          message="TEAM_LEADER 不能执行完整备份或恢复；如需换机或恢复数据，请联系 MAIN_BOSS。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Backup"
      title="备份与恢复"
      subtitle="导出当前公司本地业务数据为 JSON；恢复采用本地替换策略，不会自动写入或覆盖云端数据。"
    >
      {errorMessage ? (
        <ErrorState title="操作未完成" message={errorMessage} />
      ) : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>导出完整本地备份</Text>
        <Text style={styles.metaText}>
          备份包含本地工人、记工、同步冲突和备份元数据；不包含密码、短信验证码、访问令牌或安全存储密钥。
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isWorking}
          onPress={() => void exportBackup()}
          style={[styles.primaryButton, isWorking ? styles.disabledButton : null]}
        >
          <Text style={styles.primaryButtonText}>生成备份 JSON</Text>
        </Pressable>
      </View>

      {exportResult ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>备份结果</Text>
          <Text style={styles.fileName}>{exportResult.fileName}</Text>
          <Text style={styles.metaText}>{previewSummary(exportResult.preview)}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void shareBackup()}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>分享备份内容</Text>
          </Pressable>
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>JSON 预览</Text>
            <Text style={styles.previewText}>{jsonPreview(exportResult.content)}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>恢复本地备份</Text>
        <Text style={styles.warningText}>
          恢复会先校验结构并展示预览。确认后将替换当前公司的本地工人和记工数据，清空活跃同步队列；不会删除云端数据，也不会自动把旧备份推送到云端。
        </Text>
        <FormField
          label="备份 JSON 内容"
          multiline
          numberOfLines={8}
          placeholder="粘贴完整 worklog-local-backup JSON"
          textAlignVertical="top"
          value={restoreContent}
          onChangeText={(value) => {
            setRestoreContent(value);
            setParsedBackup(null);
            setRestoreResult(null);
          }}
          style={styles.textArea}
        />
        <Pressable
          accessibilityRole="button"
          disabled={isWorking || !restoreContent.trim()}
          onPress={parseRestoreContent}
          style={[
            styles.secondaryButton,
            isWorking || !restoreContent.trim() ? styles.disabledButton : null
          ]}
        >
          <Text style={styles.secondaryButtonText}>校验并预览</Text>
        </Pressable>
      </View>

      {parsedBackup ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>恢复预览</Text>
          <Text style={styles.metaText}>{previewSummary(parsedBackup.preview)}</Text>
          <Text style={styles.warningText}>
            策略：本地替换、不恢复活跃同步队列、不创建新的同步操作。备份中 PENDING/FAILED 状态记录恢复为 LOCAL_ONLY，CONFLICT 会继续保留为冲突状态。
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={isWorking}
            onPress={() => setConfirmVisible(true)}
            style={[styles.dangerButton, isWorking ? styles.disabledButton : null]}
          >
            <Text style={styles.primaryButtonText}>确认恢复本地数据</Text>
          </Pressable>
        </View>
      ) : null}

      {isWorking ? (
        <LoadingState
          title="正在处理备份"
          message="正在读写本地 SQLite，请不要重复触发操作。"
        />
      ) : null}

      {restoreResult ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>恢复完成</Text>
          <Text style={styles.metaText}>
            已恢复工人 {restoreResult.restoredWorkers} 个、记工{" "}
            {restoreResult.restoredWorkLogs} 条、审计事件{" "}
            {restoreResult.restoredWorkLogAuditEvents} 条、冲突{" "}
            {restoreResult.restoredSyncConflicts} 条；已清空原本地同步队列{" "}
            {restoreResult.clearedSyncOperations} 条。审计记录：
            {restoreResult.restoreAuditId}
          </Text>
        </View>
      ) : null}

      <ConfirmationDialog
        visible={confirmVisible}
        title="确认恢复本地备份？"
        message={
          parsedBackup
            ? `即将替换当前公司的本地工人和记工数据。\n\n${previewSummary(parsedBackup.preview)}\n\n该操作不会写入云端，也不会恢复活跃同步队列。`
            : "请先校验备份内容。"
        }
        confirmLabel="确认恢复"
        cancelLabel="取消"
        onConfirm={() => {
          void restoreBackup();
        }}
        onCancel={() => setConfirmVisible(false)}
      />
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  dangerButton: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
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
  textArea: {
    minHeight: 180
  },
  warningText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20
  }
});
