import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Role, type InvitationTargetRoleInput } from "@worklog/shared";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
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

export function CompanyCollaborationScreen() {
  const auth = useAuthSession();
  const companyAccess = useCompanyAccess();
  const [companyName, setCompanyName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteRole, setInviteRole] = useState<InvitationTargetRoleInput>(
    Role.TEAM_LEADER
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<CompanyMember | null>(null);

  async function runAction(action: () => Promise<void>, nextSuccessMessage: string) {
    setSubmitting(true);
    setActionError(null);
    setSuccessMessage(null);

    try {
      await action();
      setSuccessMessage(nextSuccessMessage);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "操作失败，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  if (auth.status !== "authenticated") {
    return (
      <PageContainer
        eyebrow="Company"
        subtitle="登录后才能查看公司协作、待处理邀请和成员权限。"
        title="公司协作"
      >
        <EmptyState message="请先登录账号。" title="未登录" />
      </PageContainer>
    );
  }

  const canInvite = companyAccess.capabilities?.canInviteMember === true;
  const canManageMembers = companyAccess.capabilities?.canManageMember === true;
  const canRemoveMembers = companyAccess.capabilities?.canRemoveMember === true;

  return (
    <PageContainer
      eyebrow="Company"
      subtitle="单公司协作、手机号邀请、成员角色和待处理邀请。"
      title="公司协作"
    >
      {companyAccess.status === "loading" ? (
        <LoadingState message="正在加载公司身份、成员列表和待处理邀请。" />
      ) : null}
      {companyAccess.errorMessage ? (
        <ErrorState message={companyAccess.errorMessage} title="公司协作信息加载失败" />
      ) : null}
      {actionError ? <ErrorState message={actionError} title="操作未完成" /> : null}
      {successMessage ? (
        <View style={styles.successCard}>
          <Text style={styles.successText}>{successMessage}</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardLabel}>当前公司</Text>
        <Text style={styles.cardTitle}>
          {companyAccess.company?.name ?? "尚未加入公司"}
        </Text>
        <Text style={styles.cardText}>
          当前角色：{companyAccess.currentMember?.role ?? "无公司角色"}
        </Text>
      </View>

      {!companyAccess.company ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>创建公司</Text>
          <Text style={styles.cardText}>
            首版仅支持一个公司上下文；创建后当前账号成为 MAIN_BOSS。
          </Text>
          <FormField
            label="公司名称"
            onChangeText={setCompanyName}
            placeholder="例如：城东施工队"
            value={companyName}
          />
          <ActionButton
            disabled={submitting || !companyName.trim()}
            label="创建公司"
            onPress={() =>
              void runAction(async () => {
                await companyAccess.createCompany({ name: companyName });
                setCompanyName("");
              }, "公司已创建，当前账号已成为主老板。")
            }
            primary
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>待处理邀请</Text>
        {companyAccess.pendingInvitations.length === 0 ? (
          <Text style={styles.cardText}>当前手机号暂无待接受邀请。</Text>
        ) : (
          companyAccess.pendingInvitations.map((invitation) => (
            <View key={invitation.id} style={styles.listItem}>
              <Text style={styles.itemTitle}>{invitation.companyName}</Text>
              <Text style={styles.cardText}>邀请角色：{invitation.role}</Text>
              <Text style={styles.cardText}>过期时间：{invitation.expiresAt}</Text>
              <ActionButton
                disabled={submitting}
                label="接受邀请"
                onPress={() =>
                  void runAction(
                    () => companyAccess.acceptInvitation(invitation.id),
                    "邀请已接受，已刷新当前公司上下文。"
                  )
                }
                primary
              />
            </View>
          ))
        )}
      </View>

      {companyAccess.company ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>邀请成员</Text>
          {canInvite ? (
            <>
              <FormField
                keyboardType="phone-pad"
                label="手机号"
                onChangeText={setInvitePhone}
                placeholder="请输入被邀请手机号"
                value={invitePhone}
              />
              <RoleToggle selectedRole={inviteRole} onChange={setInviteRole} />
              <ActionButton
                disabled={submitting || !invitePhone.trim()}
                label="发送邀请"
                onPress={() =>
                  void runAction(async () => {
                    await companyAccess.inviteMember({
                      companyId: companyAccess.company!.id,
                      phone: invitePhone,
                      role: inviteRole
                    });
                    setInvitePhone("");
                  }, "邀请已发送，成员接受后会加入当前公司。")
                }
                primary
              />
            </>
          ) : (
            <Text style={styles.cardText}>
              当前角色不能邀请成员；入口隐藏只是体验层限制，API 会再次校验。
            </Text>
          )}
        </View>
      ) : null}

      {companyAccess.company ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>成员列表</Text>
          {companyAccess.members.map((member) => (
            <View key={member.id} style={styles.listItem}>
              <Text style={styles.itemTitle}>{member.phone}</Text>
              <Text style={styles.cardText}>角色：{member.role}</Text>
              <View style={styles.actionRow}>
                {canManageMembers && member.role !== Role.MAIN_BOSS ? (
                  <ActionButton
                    disabled={submitting}
                    label={
                      member.role === Role.TEAM_LEADER ? "设为副老板" : "设为组长"
                    }
                    onPress={() =>
                      void runAction(
                        () =>
                          companyAccess.updateMemberRole(member.id, {
                            role:
                              member.role === Role.TEAM_LEADER
                                ? Role.DEPUTY_BOSS
                                : Role.TEAM_LEADER
                          }),
                        "成员角色已更新。"
                      )
                    }
                  />
                ) : null}
                {canRemoveMembers &&
                member.role !== Role.MAIN_BOSS &&
                member.id !== companyAccess.currentMember?.id ? (
                  <ActionButton
                    disabled={submitting}
                    label="移除成员"
                    onPress={() => setMemberToRemove(member)}
                  />
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {companyAccess.companyInvitations.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>公司邀请记录</Text>
          {companyAccess.companyInvitations.map((invitation) => (
            <Text key={invitation.id} style={styles.cardText}>
              {invitation.phone} · {invitation.role} · {invitation.status}
            </Text>
          ))}
        </View>
      ) : null}

      <ConfirmationDialog
        cancelLabel="取消"
        confirmLabel="确认移除"
        message="移除后该成员将失去当前公司的协作访问权限；已有业务记录仍按历史创建人和更新人保留。"
        onCancel={() => setMemberToRemove(null)}
        onConfirm={() =>
          void runAction(async () => {
            if (!memberToRemove) {
              return;
            }

            await companyAccess.removeMember(memberToRemove.id);
            setMemberToRemove(null);
          }, "成员已移除，并已刷新成员列表。")
        }
        title={`移除成员 ${memberToRemove?.phone ?? ""}`}
        visible={Boolean(memberToRemove)}
      />
    </PageContainer>
  );
}

function RoleToggle({
  onChange,
  selectedRole
}: {
  onChange: (role: InvitationTargetRoleInput) => void;
  selectedRole: InvitationTargetRoleInput;
}) {
  return (
    <View style={styles.actionRow}>
      <ActionButton
        label="副老板"
        onPress={() => onChange(Role.DEPUTY_BOSS)}
        primary={selectedRole === Role.DEPUTY_BOSS}
      />
      <ActionButton
        label="组长"
        onPress={() => onChange(Role.TEAM_LEADER)}
        primary={selectedRole === Role.TEAM_LEADER}
      />
    </View>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
  primary
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionButton,
        primary ? styles.primaryButton : null,
        disabled ? styles.disabledButton : null
      ]}
    >
      <Text style={[styles.actionText, primary ? styles.primaryText : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  actionText: {
    color: colors.text,
    fontWeight: "800"
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  cardLabel: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase"
  },
  cardText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  disabledButton: {
    opacity: 0.56
  },
  itemTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  listItem: {
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md
  },
  primaryButton: {
    backgroundColor: colors.cardStrong,
    borderColor: colors.cardStrong
  },
  primaryText: {
    color: colors.white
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
  }
});
