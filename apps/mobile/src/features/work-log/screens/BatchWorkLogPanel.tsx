import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  WorkUnit,
  formatBusinessDate,
  getWorkUnitLabel,
  type WorkUnit as WorkUnitValue
} from "@worklog/shared";

import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import { ConfirmationDialog, EmptyState, FormField } from "@/shared/ui";

import type { BatchWorkLogResult } from "../types";
import { workLogService } from "../workLogService";

const largeBatchThreshold = 10;
const workUnits = [
  WorkUnit.HALF_DAY,
  WorkUnit.FULL_DAY,
  WorkUnit.OVERTIME_HALF_DAY
] as const;

export function BatchWorkLogPanel({
  context,
  onCompleted,
  workers
}: {
  context: WorkerMutationContext;
  onCompleted: () => void;
  workers: LocalWorker[];
}) {
  const [search, setSearch] = useState("");
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);
  const [workDatesText, setWorkDatesText] = useState(formatBusinessDate());
  const [workUnit, setWorkUnit] = useState<WorkUnitValue>(WorkUnit.FULL_DAY);
  const [remark, setRemark] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [result, setResult] = useState<BatchWorkLogResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const visibleWorkers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return workers;
    }

    return workers.filter(
      (worker) =>
        worker.name.toLowerCase().includes(keyword) ||
        (worker.phone?.toLowerCase().includes(keyword) ?? false)
    );
  }, [search, workers]);

  const workDates = useMemo(
    () =>
      workDatesText
        .split(/[\s,，、;；]+/)
        .map((value) => value.trim())
        .filter(Boolean),
    [workDatesText]
  );
  const hasDuplicateDates = new Set(workDates).size !== workDates.length;
  const previewCount = selectedWorkerIds.length * workDates.length;

  const selectedVisibleCount = visibleWorkers.filter((worker) =>
    selectedWorkerIds.includes(worker.id)
  ).length;

  function toggleWorker(workerId: string): void {
    setSelectedWorkerIds((current) =>
      current.includes(workerId)
        ? current.filter((id) => id !== workerId)
        : [...current, workerId]
    );
  }

  function selectAllVisible(): void {
    const visibleIds = visibleWorkers.map((worker) => worker.id);

    if (visibleIds.length === 0) {
      return;
    }

    setSelectedWorkerIds((current) => {
      const currentSet = new Set(current);
      const allSelected = visibleIds.every((id) => currentSet.has(id));

      if (allSelected) {
        return current.filter((id) => !visibleIds.includes(id));
      }

      for (const id of visibleIds) {
        currentSet.add(id);
      }

      return [...currentSet];
    });
  }

  async function executeBatchSave(): Promise<void> {
    setConfirmVisible(false);
    setIsSaving(true);
    setErrorMessage(null);
    setResult(null);
    setProgressText(`准备处理 ${selectedWorkerIds.length} 人`);

    try {
      const nextResult = await workLogService.batchCreateWorkLogs(
        context,
        {
          workerIds: selectedWorkerIds,
          workDates,
          workUnit,
          remark,
          correctionReason
        },
        (completed, total) => {
          setProgressText(`已处理 ${completed}/${total}`);
        }
      );

      setResult(nextResult);
      setProgressText(null);

      if (nextResult.created.length > 0) {
        setSelectedWorkerIds([]);
        onCompleted();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "批量记工失败");
      setProgressText(null);
    } finally {
      setIsSaving(false);
    }
  }

  function submitBatch(): void {
    if (selectedWorkerIds.length === 0) {
      setErrorMessage("请至少选择一个工人");
      return;
    }

    if (workDates.length === 0) {
      setErrorMessage("请至少填写一个记工日期");
      return;
    }

    if (hasDuplicateDates) {
      setErrorMessage("日期列表中有重复日期，请检查后再提交");
      return;
    }

    if (correctionReason.trim().length < 5) {
      setErrorMessage("批量记工必须填写至少 5 个有效字符的原因");
      return;
    }

    if (previewCount > 500) {
      setErrorMessage("单次批量记工最多处理 500 条记录，请分批提交");
      return;
    }

    if (previewCount >= largeBatchThreshold) {
      setConfirmVisible(true);
      return;
    }

    void executeBatchSave();
  }

  return (
    <View style={styles.panel}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>批量记工</Text>
        <Text style={styles.metaText}>已选 {selectedWorkerIds.length} 人</Text>
      </View>

      <FormField
        label="搜索工人"
        placeholder="姓名或手机号"
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.rowActions}>
        <Pressable
          accessibilityRole="button"
          onPress={selectAllVisible}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>
            {selectedVisibleCount === visibleWorkers.length && visibleWorkers.length > 0
              ? "取消全选可见"
              : "全选可见"}
          </Text>
        </Pressable>
        <Text style={styles.metaText}>当前可见 {visibleWorkers.length} 人</Text>
      </View>

      {visibleWorkers.length === 0 ? (
        <EmptyState
          title="没有可批量记工的工人"
          message="调整搜索条件，或先在工人管理中新增可见工人。"
        />
      ) : (
        <View style={styles.workerGrid}>
          {visibleWorkers.map((worker) => {
            const active = selectedWorkerIds.includes(worker.id);

            return (
              <Pressable
                accessibilityRole="button"
                key={worker.id}
                onPress={() => toggleWorker(worker.id)}
                style={[styles.workerChip, active ? styles.workerChipActive : null]}
              >
                <Text
                  style={[
                    styles.workerChipText,
                    active ? styles.workerChipTextActive : null
                  ]}
                >
                  {worker.name}
                </Text>
                {worker.phone ? (
                  <Text
                    style={[
                      styles.workerChipMeta,
                      active ? styles.workerChipTextActive : null
                    ]}
                  >
                    {worker.phone}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <FormField
        label="记工日期（支持多个）"
        multiline
        placeholder="YYYY-MM-DD，可用逗号或换行分隔"
        value={workDatesText}
        onChangeText={setWorkDatesText}
        helperText="可填写不连续日期；每个日期都会为所选工人创建一条记录。"
      />

      <Text style={styles.metaText}>
        预览：{selectedWorkerIds.length} 人 × {workDates.length} 个日期 = {previewCount} 条记录
        {hasDuplicateDates ? "；日期有重复" : ""}
      </Text>
      <Text style={styles.metaText}>
        日期：{workDates.slice(0, 5).join("、") || "尚未填写"}
        {workDates.length > 5 ? " 等共 " + workDates.length + " 天" : ""}
      </Text>
      <Text style={styles.metaText}>
        工人：
        {workers
          .filter((worker) => selectedWorkerIds.includes(worker.id))
          .slice(0, 5)
          .map((worker) => worker.name)
          .join("、") || "尚未选择"}
        {selectedWorkerIds.length > 5 ? " 等共 " + selectedWorkerIds.length + " 人" : ""}
      </Text>

      <View style={styles.formGroup}>
        <Text style={styles.label}>统一工种</Text>
        <View style={styles.chips}>
          {workUnits.map((unit) => (
            <Pressable
              accessibilityRole="button"
              key={unit}
              onPress={() => setWorkUnit(unit)}
              style={[styles.chip, workUnit === unit ? styles.chipActive : null]}
            >
              <Text
                style={[
                  styles.chipText,
                  workUnit === unit ? styles.chipTextActive : null
                ]}
              >
                {getWorkUnitLabel(unit)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <FormField
        label="统一备注"
        multiline
        placeholder="可选"
        value={remark}
        onChangeText={setRemark}
      />

      <FormField
        label="补记原因（批量必填）"
        multiline
        placeholder="说明本次批量记工的原因"
        value={correctionReason}
        onChangeText={setCorrectionReason}
        helperText="至少 5 个有效字符；这是审计原因，与普通备注分开保存。"
      />

      <Pressable
        accessibilityRole="button"
        disabled={isSaving}
        onPress={submitBatch}
        style={[styles.primaryButton, isSaving ? styles.disabledButton : null]}
      >
        <Text style={styles.primaryButtonText}>保存批量记工</Text>
      </Pressable>

      {progressText ? <Text style={styles.metaText}>{progressText}</Text> : null}
      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      {result ? (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>
            完成：创建 {result.created.length} 条，跳过 {result.skipped.length} 条，失败 {result.failed.length} 条
          </Text>
          {result.skipped.length > 0 ? (
            <Text style={styles.metaText}>
              已跳过重复：{result.skipped.map((item) => `${item.workerName} ${item.workDate}（${item.reason}）`).join("；")}
            </Text>
          ) : null}
          {result.failed.length > 0 ? (
            <Text style={styles.errorText}>
              失败：{result.failed.map((item) => `${item.workerName} ${item.workDate}: ${item.reason}`).join("；")}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.noticeCard}>
        <Text style={styles.noticeText}>
          批量重复处理：同一工人同一天已有未删除记录时跳过该工人，并在完成结果中列出，不覆盖已有记录。
        </Text>
      </View>

      <ConfirmationDialog
        cancelLabel="取消"
        confirmLabel="确认批量保存"
        message={`将为 ${selectedWorkerIds.length} 名工人、${workDates.length} 个日期创建最多 ${previewCount} 条记录。已有记录会明确跳过，不覆盖旧数据。`}
        onCancel={() => setConfirmVisible(false)}
        onConfirm={() => void executeBatchSave()}
        title="确认大批量记工"
        visible={confirmVisible}
      />
    </View>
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
    opacity: 0.6
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 19
  },
  formGroup: {
    gap: spacing.xs
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800"
  },
  metaText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  noticeCard: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    padding: spacing.md
  },
  noticeText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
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
  resultBox: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    gap: spacing.xs,
    padding: spacing.md
  },
  resultTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 21
  },
  rowActions: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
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
  workerChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    minWidth: "47%",
    padding: spacing.md
  },
  workerChipActive: {
    backgroundColor: colors.cardStrong,
    borderColor: colors.cardStrong
  },
  workerChipMeta: {
    color: colors.muted,
    fontSize: 12
  },
  workerChipText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  workerChipTextActive: {
    color: colors.white
  },
  workerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  }
});
