import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  WorkUnit,
  canDeleteWorkLog,
  formatBusinessDate,
  getWorkUnitLabel,
  type WorkUnit as WorkUnitValue
} from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { CompanyMember } from "@/features/company/types";
import type { LocalWorker, WorkerMutationContext } from "@/features/worker/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageContainer
} from "@/shared/ui";

import type { LocalWorkLog, WorkLogFormValues } from "../types";
import { DuplicateWorkLogError, workLogService } from "../workLogService";
import { BatchWorkLogPanel } from "./BatchWorkLogPanel";

type FormMode = "create" | "edit";

const workUnits = [
  WorkUnit.HALF_DAY,
  WorkUnit.FULL_DAY,
  WorkUnit.OVERTIME_HALF_DAY
] as const;

function createEmptyForm(workerId = ""): WorkLogFormValues {
  return {
    workerId,
    workDate: formatBusinessDate(),
    workUnit: WorkUnit.FULL_DAY,
    remark: "",
    correctionReason: ""
  };
}

function toFormValues(workLog: LocalWorkLog): WorkLogFormValues {
  return {
    workerId: workLog.workerId,
    workDate: workLog.workDate,
    workUnit: workLog.workUnit,
    remark: workLog.remark ?? "",
    correctionReason: ""
  };
}

function getWorkerOwnerLabel(
  worker: LocalWorker,
  members: CompanyMember[]
): string {
  if (!worker.ownerMemberId) {
    return "未分配";
  }

  const owner = members.find((member) => member.id === worker.ownerMemberId);
  return owner ? `组长 ${owner.phone}` : "未知组长";
}

function getSyncLabel(workLog: LocalWorkLog): string {
  if (workLog.syncStatus === "PENDING") {
    return "待同步";
  }

  if (workLog.syncStatus === "FAILED") {
    return "同步失败";
  }

  if (workLog.syncStatus === "CONFLICT") {
    return "冲突待处理";
  }

  if (workLog.syncStatus === "LOCAL_ONLY") {
    return "仅本地";
  }

  return "已同步";
}

export function SingleWorkLogScreen() {
  const params = useLocalSearchParams<{ workerId?: string }>();
  const router = useRouter();
  const companyAccess = useCompanyAccess();
  const [workerSearch, setWorkerSearch] = useState("");
  const [workers, setWorkers] = useState<LocalWorker[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<LocalWorker | null>(null);
  const [workLogs, setWorkLogs] = useState<LocalWorkLog[]>([]);
  const [selectedWorkLog, setSelectedWorkLog] = useState<LocalWorkLog | null>(null);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [formValues, setFormValues] = useState<WorkLogFormValues>(createEmptyForm());
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [workLogToDelete, setWorkLogToDelete] = useState<LocalWorkLog | null>(null);

  const workLogContext = useMemo<WorkerMutationContext | null>(() => {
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

  const canDeleteSelected = Boolean(
    workLogContext &&
      selectedWorker &&
      canDeleteWorkLog(
        workLogContext.role,
        selectedWorker.ownerMemberId,
        workLogContext.currentMemberId
      )
  );
  const singleVisibleWorkers = useMemo(() => {
    const keyword = workerSearch.trim().toLowerCase();

    if (!keyword) {
      return workers;
    }

    return workers.filter(
      (worker) =>
        worker.name.toLowerCase().includes(keyword) ||
        (worker.phone?.toLowerCase().includes(keyword) ?? false)
    );
  }, [workerSearch, workers]);

  const loadWorkers = useCallback(async () => {
    if (!workLogContext) {
      setWorkers([]);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      setWorkers(await workLogService.listVisibleWorkers(workLogContext));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "工人列表加载失败");
    } finally {
      setIsLoading(false);
    }
  }, [workLogContext]);

  const loadWorkLogs = useCallback(
    async (workerId?: string) => {
      if (!workLogContext || !workerId) {
        setWorkLogs([]);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        setWorkLogs(
          await workLogService.listWorkLogs(workLogContext, {
            workerId
          })
        );
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "记工记录加载失败");
      } finally {
        setIsLoading(false);
      }
    },
    [workLogContext]
  );

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  const selectWorker = useCallback(
    (worker: LocalWorker) => {
      setSelectedWorker(worker);
      setSelectedWorkLog(null);
      setFormMode("create");
      setFormValues(createEmptyForm(worker.id));
      setSuccessMessage(null);
      void loadWorkLogs(worker.id);
    },
    [loadWorkLogs]
  );

  useEffect(() => {
    if (!params.workerId || selectedWorker?.id === params.workerId) {
      return;
    }

    const targetWorker = workers.find((worker) => worker.id === params.workerId);

    if (targetWorker) {
      selectWorker(targetWorker);
    }
  }, [params.workerId, selectWorker, selectedWorker?.id, workers]);

  const selectWorkLogForEdit = useCallback((workLog: LocalWorkLog) => {
    setSelectedWorkLog(workLog);
    setFormMode("edit");
    setFormValues(toFormValues(workLog));
    setSuccessMessage(null);
  }, []);

  const resetCreateForm = useCallback(() => {
    setSelectedWorkLog(null);
    setFormMode("create");
    setFormValues(createEmptyForm(selectedWorker?.id ?? ""));
  }, [selectedWorker]);

  const submitWorkLog = useCallback(async () => {
    if (!workLogContext) {
      return;
    }

    if (!formValues.workerId) {
      setErrorMessage("请先选择工人");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (formMode === "edit" && selectedWorkLog) {
        const updated = await workLogService.updateWorkLog(
          workLogContext,
          selectedWorkLog.id,
          formValues
        );
        setSelectedWorkLog(updated);
        setFormValues(toFormValues(updated));
        setSuccessMessage("记工记录已更新，并已加入同步队列。");
      } else {
        const created = await workLogService.createWorkLog(workLogContext, formValues);
        setSelectedWorkLog(created);
        setFormMode("edit");
        setFormValues(toFormValues(created));
        setSuccessMessage("记工记录已保存到本地，并已加入同步队列。");
      }

      await loadWorkLogs(formValues.workerId);
    } catch (error) {
      if (error instanceof DuplicateWorkLogError) {
        setSelectedWorkLog(error.existingWorkLog);
        setFormMode("edit");
        setFormValues(toFormValues(error.existingWorkLog));
        setErrorMessage(error.message);
      } else {
        setErrorMessage(error instanceof Error ? error.message : "记工保存失败");
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    formMode,
    formValues,
    loadWorkLogs,
    selectedWorkLog,
    workLogContext
  ]);

  const confirmDelete = useCallback(async () => {
    if (!workLogContext || !workLogToDelete) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await workLogService.deleteWorkLog(
        workLogContext,
        workLogToDelete.id,
        formValues.correctionReason ?? ""
      );
      setSuccessMessage("记工记录已软删除，并已加入同步队列。");
      setWorkLogToDelete(null);
      setSelectedWorkLog(null);
      resetCreateForm();
      await loadWorkLogs(workLogToDelete.workerId);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "记工删除失败");
    } finally {
      setIsLoading(false);
    }
  }, [
    formValues.correctionReason,
    loadWorkLogs,
    resetCreateForm,
    workLogContext,
    workLogToDelete
  ]);

  if (companyAccess.status === "loading") {
    return <LoadingState title="正在加载公司权限" message="记工页面依赖当前公司和角色上下文。" />;
  }

  if (!companyAccess.company || !companyAccess.currentMember || !workLogContext) {
    return (
      <PageContainer title="单人工记录入" subtitle="需要先登录并加入公司后才能记工。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再进入记工。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Work Entry"
      title="单人工记录入"
      subtitle="选择一个工人、业务日期和工种；历史补工直接选择过去日期。"
    >
      {errorMessage ? (
        <ErrorState
          title="操作未完成"
          message={errorMessage}
          actionLabel="重新加载"
          onAction={() => {
            void loadWorkers();
            void loadWorkLogs(selectedWorker?.id);
          }}
        />
      ) : null}

      {successMessage ? (
        <View style={styles.successCard}>
          <Text style={styles.successText}>{successMessage}</Text>
        </View>
      ) : null}

      <View style={styles.panel}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>选择工人</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push(
                selectedWorker
                  ? `/work-logs/audit?workerId=${selectedWorker.id}`
                  : "/work-logs/audit"
              )
            }
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>查看审计记录</Text>
          </Pressable>
        </View>
        <FormField
          label="搜索工人"
          placeholder="姓名或手机号"
          value={workerSearch}
          onChangeText={setWorkerSearch}
        />
        {singleVisibleWorkers.length === 0 ? (
          <EmptyState
            title="暂无可记工工人"
            message="请先在工人管理中新增工人；组长只能看到归属自己的工人。"
          />
        ) : (
          singleVisibleWorkers.map((worker) => (
            <Pressable
              accessibilityRole="button"
              key={worker.id}
              onPress={() => selectWorker(worker)}
              style={[
                styles.workerCard,
                selectedWorker?.id === worker.id ? styles.selectedCard : null
              ]}
            >
              <Text style={styles.workerName}>{worker.name}</Text>
              <Text style={styles.metaText}>
                {worker.phone ? `手机号 ${worker.phone}` : "未填写手机号"}
              </Text>
              <Text style={styles.metaText}>
                归属：{getWorkerOwnerLabel(worker, companyAccess.members)}
              </Text>
            </Pressable>
          ))
        )}
      </View>

      <BatchWorkLogPanel
        context={workLogContext}
        onCompleted={() => void loadWorkLogs(selectedWorker?.id)}
        workers={workers}
      />

      <View style={styles.panel}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>
            {formMode === "edit" ? "编辑记工" : "新增记工"}
          </Text>
          {formMode === "edit" ? (
            <Pressable
              accessibilityRole="button"
              onPress={resetCreateForm}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>改为新增</Text>
            </Pressable>
          ) : null}
        </View>

        <FormField
          label="业务日期"
          placeholder="YYYY-MM-DD"
          value={formValues.workDate}
          onChangeText={(workDate) =>
            setFormValues((current) => ({ ...current, workDate }))
          }
          helperText="历史补工请填写过去日期，格式必须为 YYYY-MM-DD。"
        />

        <View style={styles.formGroup}>
          <Text style={styles.label}>工种</Text>
          <View style={styles.chips}>
            {workUnits.map((workUnit) => (
              <WorkUnitChip
                key={workUnit}
                active={formValues.workUnit === workUnit}
                workUnit={workUnit}
                onPress={() =>
                  setFormValues((current) => ({ ...current, workUnit }))
                }
              />
            ))}
          </View>
        </View>

        <FormField
          label="备注"
          multiline
          placeholder="可选"
          value={formValues.remark}
          onChangeText={(remark) =>
            setFormValues((current) => ({ ...current, remark }))
          }
        />

        <FormField
          label="补记/修改原因"
          multiline
          placeholder="历史补记、修改或删除时必填"
          value={formValues.correctionReason ?? ""}
          onChangeText={(correctionReason) =>
            setFormValues((current) => ({ ...current, correctionReason }))
          }
          helperText="历史日期补记、修改和删除至少填写 5 个有效字符；不会与普通备注混用。"
        />

        <View style={styles.rowActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => void submitWorkLog()}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              {formMode === "edit" ? "保存修改" : "保存记工"}
            </Text>
          </Pressable>
          {formMode === "edit" && selectedWorkLog && canDeleteSelected ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setWorkLogToDelete(selectedWorkLog)}
              style={styles.dangerButton}
            >
              <Text style={styles.dangerButtonText}>删除记录</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {isLoading ? <LoadingState title="正在处理" message="读取本地数据或写入同步队列。" /> : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>当前工人历史记录</Text>
        {!selectedWorker ? (
          <EmptyState title="尚未选择工人" message="选择工人后可查看并编辑历史记工。" />
        ) : workLogs.length === 0 ? (
          <EmptyState
            title="暂无记工记录"
            message="保存第一条记录后会显示在这里。"
          />
        ) : (
          workLogs.map((workLog) => (
            <Pressable
              accessibilityRole="button"
              key={workLog.id}
              onPress={() => selectWorkLogForEdit(workLog)}
              style={[
                styles.workLogCard,
                selectedWorkLog?.id === workLog.id ? styles.selectedCard : null
              ]}
            >
              <View style={styles.headerRow}>
                <Text style={styles.workDate}>{workLog.workDate}</Text>
                <Text style={styles.syncBadge}>{getSyncLabel(workLog)}</Text>
              </View>
              <Text style={styles.metaText}>{getWorkUnitLabel(workLog.workUnit)}</Text>
              {workLog.remark ? <Text style={styles.remark}>{workLog.remark}</Text> : null}
            </Pressable>
          ))
        )}
      </View>

      <View style={styles.noticeCard}>
        <Text style={styles.noticeText}>
          重复规则：同一工人同一天只能有一条未删除记工记录；如果已存在，系统会提示并切换到编辑已有记录。
        </Text>
      </View>

      <ConfirmationDialog
        cancelLabel="取消"
        confirmLabel="确认删除"
        message="删除需要填写补记/修改原因。确认后会软删除记录、保存审计事件并加入同步队列。"
        onCancel={() => setWorkLogToDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`删除 ${workLogToDelete?.workDate ?? ""} 记工记录`}
        visible={Boolean(workLogToDelete)}
      />
    </PageContainer>
  );
}

function WorkUnitChip({
  active,
  onPress,
  workUnit
}: {
  active: boolean;
  onPress: () => void;
  workUnit: WorkUnitValue;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, active ? styles.chipActive : null]}
    >
      <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
        {getWorkUnitLabel(workUnit)}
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
  dangerButton: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  dangerButtonText: {
    color: colors.white,
    fontWeight: "900"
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
  remark: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20
  },
  rowActions: {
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
  selectedCard: {
    borderColor: colors.accent,
    borderWidth: 2
  },
  successCard: {
    backgroundColor: "#edf8f1",
    borderColor: "#b7dfc3",
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md
  },
  successText: {
    color: colors.success,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20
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
  workLogCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  workerCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  workerName: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  }
});
