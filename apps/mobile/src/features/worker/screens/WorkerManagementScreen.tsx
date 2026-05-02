import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Role,
  canAssignWorker,
  canDeleteWorker,
  canEditWorker,
  canExportWorkerData,
  getWorkUnitLabel,
  getWorkUnitValue
} from "@worklog/shared";

import { useCompanyAccess } from "@/features/company/CompanyAccessContext";
import type { CompanyMember } from "@/features/company/types";
import { colors, radii, spacing } from "@/shared/constants/theme";
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageContainer
} from "@/shared/ui";

import { workerService } from "../workerService";
import type {
  LocalWorker,
  OwnerFilter,
  WorkerDetail,
  WorkerFormValues,
  WorkerMutationContext
} from "../types";

type FormMode = "create" | "edit" | null;

const emptyForm: WorkerFormValues = {
  name: "",
  phone: "",
  ownerMemberId: null,
  remark: ""
};

function getOwnerLabel(
  ownerMemberId: string | null,
  members: CompanyMember[]
): string {
  if (!ownerMemberId) {
    return "未分配";
  }

  const owner = members.find((member) => member.id === ownerMemberId);
  return owner ? `组长 ${owner.phone}` : "未知组长";
}

function getSyncLabel(worker: LocalWorker): string {
  if (worker.syncStatus === "PENDING") {
    return "待同步";
  }

  if (worker.syncStatus === "FAILED") {
    return "同步失败";
  }

  if (worker.syncStatus === "CONFLICT") {
    return "冲突待处理";
  }

  if (worker.syncStatus === "LOCAL_ONLY") {
    return "仅本地";
  }

  return "已同步";
}

function getWorkLogSyncLabel(syncStatus: WorkerDetail["historicalWorkLogs"][number]["syncStatus"]): string {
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

function formatStatNumber(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }

  return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function toFormValues(worker: LocalWorker): WorkerFormValues {
  return {
    name: worker.name,
    phone: worker.phone ?? "",
    ownerMemberId: worker.ownerMemberId,
    remark: worker.remark ?? ""
  };
}

export function WorkerManagementScreen() {
  const router = useRouter();
  const companyAccess = useCompanyAccess();
  const [workers, setWorkers] = useState<LocalWorker[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<WorkerDetail | null>(null);
  const [search, setSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("ALL");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [formValues, setFormValues] = useState<WorkerFormValues>(emptyForm);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [workerToDelete, setWorkerToDelete] = useState<LocalWorker | null>(null);

  const workerContext = useMemo<WorkerMutationContext | null>(() => {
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

  const teamLeaders = useMemo(
    () =>
      companyAccess.members.filter((member) => member.role === Role.TEAM_LEADER),
    [companyAccess.members]
  );
  const canAssign = workerContext ? canAssignWorker(workerContext.role) : false;
  const canDelete = workerContext ? canDeleteWorker(workerContext.role) : false;
  const canExportSelectedWorker = Boolean(
    workerContext &&
      selectedDetail &&
      canExportWorkerData(
        workerContext.role,
        selectedDetail.worker.ownerMemberId,
        workerContext.currentMemberId
      )
  );

  const loadWorkers = useCallback(async () => {
    if (!workerContext) {
      setWorkers([]);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const filters: { search?: string; ownerMemberId?: Exclude<OwnerFilter, "ALL"> } = {};
      const trimmedSearch = search.trim();

      if (trimmedSearch) {
        filters.search = trimmedSearch;
      }

      if (ownerFilter !== "ALL") {
        filters.ownerMemberId = ownerFilter;
      }

      setWorkers(await workerService.listWorkers(workerContext, filters));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "工人列表加载失败");
    } finally {
      setIsLoading(false);
    }
  }, [ownerFilter, search, workerContext]);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  const openDetail = useCallback(
    async (workerId: string) => {
      if (!workerContext) {
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const range: { startDate?: string; endDate?: string } = {};

        if (rangeStart.trim()) {
          range.startDate = rangeStart.trim();
        }

        if (rangeEnd.trim()) {
          range.endDate = rangeEnd.trim();
        }

        setSelectedDetail(await workerService.getWorkerDetail(workerContext, workerId, range));
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "工人详情加载失败");
      } finally {
        setIsLoading(false);
      }
    },
    [rangeEnd, rangeStart, workerContext]
  );

  const submitWorker = useCallback(async () => {
    if (!workerContext) {
      return;
    }

    if (!formValues.name.trim()) {
      setSuccessMessage(null);
      setErrorMessage("工人姓名不能为空");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (formMode === "edit" && selectedDetail) {
        const updated = await workerService.updateWorker(
          workerContext,
          selectedDetail.worker.id,
          formValues
        );
        await loadWorkers();
        await openDetail(updated.id);
        setSuccessMessage("工人信息已更新，并已加入同步队列。");
      } else {
        const created = await workerService.createWorker(workerContext, formValues);
        await loadWorkers();
        await openDetail(created.id);
        setSuccessMessage("工人已保存到本地，并已加入同步队列。");
      }

      setFormMode(null);
      setFormValues(emptyForm);
    } catch (error) {
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : "工人保存失败");
    } finally {
      setIsLoading(false);
    }
  }, [
    formMode,
    formValues,
    loadWorkers,
    openDetail,
    selectedDetail,
    workerContext
  ]);

  const confirmDelete = useCallback(async () => {
    if (!workerContext || !workerToDelete) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const deletedWorkerName = workerToDelete.name;
      await workerService.deleteWorker(workerContext, workerToDelete.id);
      setWorkerToDelete(null);
      setSelectedDetail(null);
      await loadWorkers();
      setSuccessMessage(`工人 ${deletedWorkerName} 已软删除，并已加入同步队列。`);
    } catch (error) {
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : "工人删除失败");
    } finally {
      setIsLoading(false);
    }
  }, [loadWorkers, workerContext, workerToDelete]);

  const startCreate = useCallback(() => {
    setSelectedDetail(null);
    setSuccessMessage(null);
    setFormMode("create");
    setFormValues({
      ...emptyForm,
      ownerMemberId:
        workerContext?.role === Role.TEAM_LEADER
          ? workerContext.currentMemberId
          : null
    });
  }, [workerContext]);

  const startEdit = useCallback((worker: LocalWorker) => {
    setSuccessMessage(null);
    setFormMode("edit");
    setFormValues(toFormValues(worker));
  }, []);

  if (companyAccess.status === "loading") {
    return <LoadingState title="正在加载公司权限" message="Worker 页面依赖当前公司和角色上下文。" />;
  }

  if (!companyAccess.company || !companyAccess.currentMember || !workerContext) {
    return (
      <PageContainer title="工人管理" subtitle="需要先登录并加入公司后才能管理工人。">
        <EmptyState
          title="暂无公司上下文"
          message="请先创建公司或接受公司邀请，再进入工人管理。"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      eyebrow="Workers"
      title="工人管理"
      subtitle="本地优先保存；新增、编辑和删除会立即更新界面，并写入同步队列。"
    >
      {errorMessage ? (
        <ErrorState
          title="操作未完成"
          message={errorMessage}
          actionLabel="重新加载"
          onAction={() => void loadWorkers()}
        />
      ) : null}
      {successMessage ? (
        <View style={styles.successCard}>
          <Text style={styles.successText}>{successMessage}</Text>
        </View>
      ) : null}

      <View style={styles.toolbar}>
        <FormField
          label="搜索工人"
          placeholder="姓名或手机号"
          value={search}
          onChangeText={setSearch}
        />
        <Pressable accessibilityRole="button" onPress={startCreate} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>新增工人</Text>
        </Pressable>
      </View>

      {workerContext.role !== Role.TEAM_LEADER ? (
        <View style={styles.filterCard}>
          <Text style={styles.sectionTitle}>归属过滤</Text>
          <View style={styles.chips}>
            <FilterChip
              active={ownerFilter === "ALL"}
              label="全部"
              onPress={() => setOwnerFilter("ALL")}
            />
            <FilterChip
              active={ownerFilter === "UNASSIGNED"}
              label="未分配"
              onPress={() => setOwnerFilter("UNASSIGNED")}
            />
            {teamLeaders.map((member) => (
              <FilterChip
                key={member.id}
                active={ownerFilter === member.id}
                label={member.phone}
                onPress={() => setOwnerFilter(member.id)}
              />
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.noticeCard}>
          <Text style={styles.noticeText}>组长仅能查看和编辑归属于自己的工人。</Text>
        </View>
      )}

      {formMode ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>
            {formMode === "create" ? "新增工人" : "编辑工人"}
          </Text>
          <FormField
            label="姓名"
            placeholder="例如：张三"
            value={formValues.name}
            onChangeText={(name) => setFormValues((current) => ({ ...current, name }))}
          />
          <FormField
            keyboardType="phone-pad"
            label="手机号"
            placeholder="可选"
            value={formValues.phone}
            onChangeText={(phone) => setFormValues((current) => ({ ...current, phone }))}
          />
          {canAssign ? (
            <View style={styles.formGroup}>
              <Text style={styles.label}>归属组长</Text>
              <View style={styles.chips}>
                <FilterChip
                  active={!formValues.ownerMemberId}
                  label="未分配"
                  onPress={() =>
                    setFormValues((current) => ({
                      ...current,
                      ownerMemberId: null
                    }))
                  }
                />
                {teamLeaders.map((member) => (
                  <FilterChip
                    key={member.id}
                    active={formValues.ownerMemberId === member.id}
                    label={member.phone}
                    onPress={() =>
                      setFormValues((current) => ({
                        ...current,
                        ownerMemberId: member.id
                      }))
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}
          <FormField
            label="备注"
            multiline
            placeholder="可选"
            value={formValues.remark}
            onChangeText={(remark) => setFormValues((current) => ({ ...current, remark }))}
          />
          <View style={styles.rowActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFormMode(null);
                setFormValues(emptyForm);
              }}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>取消</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => void submitWorker()}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>保存</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {isLoading ? <LoadingState title="正在处理" message="读取本地数据或写入同步队列。" /> : null}

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>工人列表</Text>
        {workers.length === 0 ? (
          <EmptyState
            title={search.trim() || ownerFilter !== "ALL" ? "未找到匹配工人" : "暂无工人"}
            message={
              search.trim() || ownerFilter !== "ALL"
                ? "请调整搜索关键词或归属过滤条件。"
                : "新增工人后会立即保存在本地并等待云端同步。"
            }
          />
        ) : (
          workers.map((worker) => (
            <Pressable
              accessibilityRole="button"
              key={worker.id}
              onPress={() => void openDetail(worker.id)}
              style={styles.workerCard}
            >
              <View style={styles.workerHeader}>
                <Text style={styles.workerName}>{worker.name}</Text>
                <Text style={styles.syncBadge}>{getSyncLabel(worker)}</Text>
              </View>
              <Text style={styles.metaText}>
                {worker.phone ? `手机号 ${worker.phone}` : "未填写手机号"}
              </Text>
              <Text style={styles.metaText}>
                归属：{getOwnerLabel(worker.ownerMemberId, companyAccess.members)}
              </Text>
              {worker.remark ? <Text style={styles.remark}>{worker.remark}</Text> : null}
            </Pressable>
          ))
        )}
      </View>

      {selectedDetail ? (
        <View style={styles.panel}>
          <View style={styles.workerHeader}>
            <Text style={styles.sectionTitle}>{selectedDetail.worker.name}</Text>
            <Text style={styles.syncBadge}>{getSyncLabel(selectedDetail.worker)}</Text>
          </View>
          <Text style={styles.metaText}>
            手机号：{selectedDetail.worker.phone ?? "未填写"}
          </Text>
          <Text style={styles.metaText}>
            归属：{getOwnerLabel(selectedDetail.worker.ownerMemberId, companyAccess.members)}
          </Text>
          <Text style={styles.metaText}>
            备注：{selectedDetail.worker.remark ?? "无"}
          </Text>

          <Text style={styles.sectionTitle}>累计统计</Text>
          <View style={styles.statsGrid}>
            <StatCard
              label="累计工日"
              value={formatStatNumber(selectedDetail.stats.totalWorkDays)}
            />
            <StatCard
              label="记录数"
              value={`${selectedDetail.stats.totalRecordCount}`}
            />
            <StatCard
              label="最近记工"
              value={selectedDetail.stats.latestWorkDate ?? "暂无"}
            />
            <StatCard
              label="半天记录"
              value={`${selectedDetail.stats.halfDayRecordCount}`}
            />
            <StatCard
              label="加班记录"
              value={`${selectedDetail.stats.overtimeRecordCount}`}
            />
            <StatCard
              label="有备注记录"
              value={`${selectedDetail.stats.recordsWithRemarksCount}`}
            />
            <StatCard
              label="平均工日/条"
              value={formatStatNumber(selectedDetail.stats.averageWorkDaysPerRecord)}
            />
          </View>

          <View style={styles.rangeBox}>
            <Text style={styles.sectionTitle}>时间范围统计</Text>
            <View style={styles.rangeInputs}>
              <FormField
                label="开始日期"
                placeholder="YYYY-MM-DD"
                value={rangeStart}
                onChangeText={setRangeStart}
              />
              <FormField
                label="结束日期"
                placeholder="YYYY-MM-DD"
                value={rangeEnd}
                onChangeText={setRangeEnd}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void openDetail(selectedDetail.worker.id)}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>刷新范围统计</Text>
            </Pressable>
            <Text style={styles.metaText}>日期范围为包含式过滤，留空表示不限制边界。</Text>
            <View style={styles.statsGrid}>
              <StatCard
                label="范围工日"
                value={formatStatNumber(selectedDetail.stats.selectedRange.totalWorkDays)}
              />
              <StatCard
                label="范围记录"
                value={`${selectedDetail.stats.selectedRange.totalRecordCount}`}
              />
              <StatCard
                label="范围半天"
                value={`${selectedDetail.stats.selectedRange.halfDayRecordCount}`}
              />
              <StatCard
                label="范围加班"
                value={`${selectedDetail.stats.selectedRange.overtimeRecordCount}`}
              />
              <StatCard
                label="范围有备注"
                value={`${selectedDetail.stats.selectedRange.recordsWithRemarksCount}`}
              />
              <StatCard
                label="范围平均"
                value={formatStatNumber(
                  selectedDetail.stats.selectedRange.averageWorkDaysPerRecord
                )}
              />
            </View>
          </View>

          <View style={styles.rowActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push(`/work-logs?workerId=${encodeURIComponent(selectedDetail.worker.id)}`)
              }
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>继续记工</Text>
            </Pressable>
            {canExportSelectedWorker ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push(
                    `/exports?workerId=${encodeURIComponent(selectedDetail.worker.id)}`
                  )
                }
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>导出该工人</Text>
              </Pressable>
            ) : (
              <Text style={styles.metaText}>当前角色无该工人导出权限。</Text>
            )}
          </View>

          <View style={styles.rowActions}>
            {canEditWorker(
              workerContext.role,
              selectedDetail.worker.ownerMemberId,
              workerContext.currentMemberId
            ) ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => startEdit(selectedDetail.worker)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>编辑工人</Text>
              </Pressable>
            ) : null}
            {canDelete ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setWorkerToDelete(selectedDetail.worker)}
                style={styles.dangerButton}
              >
                <Text style={styles.dangerButtonText}>删除工人</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.historyBox}>
            <Text style={styles.sectionTitle}>历史记工</Text>
            {selectedDetail.historicalWorkLogs.length === 0 ? (
              <EmptyState title="暂无记工记录" message="后续记工功能写入后会在这里显示。" />
            ) : (
              selectedDetail.historicalWorkLogs.map((workLog) => (
                <View key={workLog.id} style={styles.historyRow}>
                  <View style={styles.workerHeader}>
                    <Text style={styles.historyDate}>{workLog.workDate}</Text>
                    <Text style={styles.syncBadge}>
                      {getWorkLogSyncLabel(workLog.syncStatus)}
                    </Text>
                  </View>
                  <Text style={styles.metaText}>
                    {getWorkUnitLabel(workLog.workUnit)}，计{" "}
                    {formatStatNumber(getWorkUnitValue(workLog.workUnit))} 工日
                  </Text>
                  {workLog.remark ? <Text style={styles.remark}>{workLog.remark}</Text> : null}
                </View>
              ))
            )}
          </View>
        </View>
      ) : null}

      <ConfirmationDialog
        cancelLabel="取消"
        confirmLabel="确认删除"
        message="删除后会软删除工人并保留历史记工记录，同时生成待同步删除操作。"
        onCancel={() => setWorkerToDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`删除工人 ${workerToDelete?.name ?? ""}`}
        visible={Boolean(workerToDelete)}
      />
    </PageContainer>
  );
}

function FilterChip({
  active,
  label,
  onPress
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, active ? styles.chipActive : null]}
    >
      <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>{label}</Text>
    </Pressable>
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
    backgroundColor: colors.danger,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  dangerButtonText: {
    color: colors.white,
    fontWeight: "900"
  },
  filterCard: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  formGroup: {
    gap: spacing.xs
  },
  historyBox: {
    gap: spacing.sm
  },
  historyDate: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  historyRow: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    gap: spacing.xs,
    padding: spacing.md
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
    fontWeight: "800"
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
  rangeBox: {
    gap: spacing.sm
  },
  rangeInputs: {
    gap: spacing.sm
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
    backgroundColor: colors.background,
    borderRadius: radii.md,
    flex: 1,
    minWidth: 110,
    padding: spacing.md
  },
  statValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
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
  toolbar: {
    gap: spacing.md
  },
  workerCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  workerHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  workerName: {
    color: colors.text,
    flex: 1,
    fontSize: 18,
    fontWeight: "900"
  }
});
