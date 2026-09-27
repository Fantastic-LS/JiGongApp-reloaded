import { randomUUID } from "node:crypto";

import { and, eq, gt, isNull, sql } from "drizzle-orm";

import {
  InvitationStatus,
  Role,
  type InvitationStatus as InvitationStatusValue,
  type InvitationTargetRoleInput,
  type Role as RoleValue
} from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import {
  backupMetadata,
  companies as companiesTable,
  companyMembers as companyMembersTable,
  invitations as invitationsTable,
  syncConflicts,
  syncOperations,
  users as usersTable,
  workers,
  workLogAuditEvents,
  workLogs
} from "../../db/schema.js";
import type { AuthenticatedUser } from "../auth/service.js";

export type CompanyRecord = {
  id: string;
  name: string;
  ownerUserId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type CompanyMemberRecord = {
  id: string;
  companyId: string;
  userId: string;
  phone: string;
  role: RoleValue;
  joinedAt: Date;
  removedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type InvitationRecord = {
  id: string;
  companyId: string;
  companyName?: string;
  phone: string;
  role: InvitationTargetRoleInput;
  status: InvitationStatusValue;
  invitedByUserId: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type PublicCompany = {
  id: string;
  name: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicCompanyMember = {
  id: string;
  companyId: string;
  userId: string;
  phone: string;
  role: RoleValue;
  joinedAt: string;
};

export type PublicInvitation = {
  id: string;
  companyId: string;
  companyName: string;
  phone: string;
  role: InvitationTargetRoleInput;
  status: InvitationStatusValue;
  invitedByUserId: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
};

export type CompanyRepository = {
  createCompany(
    name: string,
    owner: AuthenticatedUser,
    now?: Date
  ): Promise<{ company: CompanyRecord; member: CompanyMemberRecord }>;
  hasActiveMembershipForUser(userId: string): Promise<boolean>;
  findActiveMembershipByUserId(userId: string): Promise<CompanyMemberRecord | null>;
  findActiveMember(
    companyId: string,
    userId: string
  ): Promise<CompanyMemberRecord | null>;
  findMemberById(memberId: string): Promise<CompanyMemberRecord | null>;
  listActiveMembers(companyId: string): Promise<CompanyMemberRecord[]>;
  getCompany(companyId: string): Promise<CompanyRecord | null>;
  updateMemberRole(
    member: CompanyMemberRecord,
    role: InvitationTargetRoleInput,
    now?: Date
  ): Promise<CompanyMemberRecord>;
  removeMember(member: CompanyMemberRecord, now?: Date): Promise<CompanyMemberRecord>;
  createMemberFromInvitation(
    invitation: InvitationRecord,
    user: AuthenticatedUser,
    now?: Date
  ): Promise<CompanyMemberRecord>;
  createInvitation(
    input: {
      companyId: string;
      phone: string;
      role: InvitationTargetRoleInput;
      invitedByUserId: string;
      expiresAt?: Date;
    },
    now?: Date
  ): Promise<InvitationRecord>;
  findInvitationById(invitationId: string): Promise<InvitationRecord | null>;
  findPendingInvitation(
    companyId: string,
    phone: string
  ): Promise<InvitationRecord | null>;
  listInvitationsForCompany(companyId: string): Promise<InvitationRecord[]>;
  listPendingInvitationsForPhone(
    phone: string,
    now?: Date
  ): Promise<InvitationRecord[]>;
  expireInvitation(invitation: InvitationRecord, now?: Date): Promise<void>;
  toPublicCompany(company: CompanyRecord): PublicCompany;
  toPublicMember(member: CompanyMemberRecord): PublicCompanyMember;
  toPublicInvitation(invitation: InvitationRecord): PublicInvitation;
  resetForTests(): Promise<void>;
};

function toPublicCompany(company: CompanyRecord): PublicCompany {
  return {
    id: company.id,
    name: company.name,
    ownerUserId: company.ownerUserId,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString()
  };
}

function toPublicMember(member: CompanyMemberRecord): PublicCompanyMember {
  return {
    id: member.id,
    companyId: member.companyId,
    userId: member.userId,
    phone: member.phone,
    role: member.role,
    joinedAt: member.joinedAt.toISOString()
  };
}

function toPublicInvitation(invitation: InvitationRecord): PublicInvitation {
  return {
    id: invitation.id,
    companyId: invitation.companyId,
    companyName: invitation.companyName ?? "未知公司",
    phone: invitation.phone,
    role: invitation.role,
    status: invitation.status,
    invitedByUserId: invitation.invitedByUserId,
    expiresAt: invitation.expiresAt.toISOString(),
    acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
    createdAt: invitation.createdAt.toISOString()
  };
}

function isActiveCompany(company: CompanyRecord | null | undefined): company is CompanyRecord {
  return Boolean(company && !company.deletedAt);
}

function isActiveMember(member: CompanyMemberRecord): boolean {
  return !member.removedAt;
}

function toInvitationRole(role: RoleValue): InvitationTargetRoleInput {
  if (role === Role.MAIN_BOSS) {
    throw new Error("MAIN_BOSS is not a valid invitation target role");
  }

  return role;
}

function mapCompany(row: typeof companiesTable.$inferSelect): CompanyRecord {
  return {
    id: row.id,
    name: row.name,
    ownerUserId: row.ownerUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt
  };
}

function mapMember(
  row: typeof companyMembersTable.$inferSelect,
  phone: string
): CompanyMemberRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    userId: row.userId,
    phone,
    role: row.role,
    joinedAt: row.joinedAt,
    removedAt: row.removedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function mapInvitation(
  row: typeof invitationsTable.$inferSelect,
  companyName?: string
): InvitationRecord {
  const invitation: InvitationRecord = {
    id: row.id,
    companyId: row.companyId,
    phone: row.phone,
    role: toInvitationRole(row.role),
    status: row.status,
    invitedByUserId: row.invitedByUserId,
    expiresAt: row.expiresAt,
    acceptedAt: row.acceptedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };

  if (companyName !== undefined) {
    invitation.companyName = companyName;
  }

  return invitation;
}

export function createCompanyRepository(): CompanyRepository {
  const companiesById = new Map<string, CompanyRecord>();
  const membersById = new Map<string, CompanyMemberRecord>();
  const invitationsById = new Map<string, InvitationRecord>();

  function withCompanyName(invitation: InvitationRecord): InvitationRecord {
    const companyName =
      companiesById.get(invitation.companyId)?.name ?? invitation.companyName;

    return companyName ? { ...invitation, companyName } : { ...invitation };
  }

  return {
    async createCompany(
      name: string,
      owner: AuthenticatedUser,
      now = new Date()
    ): Promise<{ company: CompanyRecord; member: CompanyMemberRecord }> {
      const company: CompanyRecord = {
        id: randomUUID(),
        name,
        ownerUserId: owner.id,
        createdAt: now,
        updatedAt: now,
        deletedAt: null
      };
      const member: CompanyMemberRecord = {
        id: randomUUID(),
        companyId: company.id,
        userId: owner.id,
        phone: owner.phone,
        role: Role.MAIN_BOSS,
        joinedAt: now,
        removedAt: null,
        createdAt: now,
        updatedAt: now
      };

      companiesById.set(company.id, company);
      membersById.set(member.id, member);
      return { company, member };
    },

    async hasActiveMembershipForUser(userId: string): Promise<boolean> {
      return [...membersById.values()].some(
        (member) =>
          member.userId === userId &&
          isActiveMember(member) &&
          isActiveCompany(companiesById.get(member.companyId))
      );
    },

    async findActiveMembershipByUserId(
      userId: string
    ): Promise<CompanyMemberRecord | null> {
      return (
        [...membersById.values()].find(
          (member) =>
            member.userId === userId &&
            isActiveMember(member) &&
            isActiveCompany(companiesById.get(member.companyId))
        ) ?? null
      );
    },

    async findActiveMember(
      companyId: string,
      userId: string
    ): Promise<CompanyMemberRecord | null> {
      return (
        [...membersById.values()].find(
          (member) =>
            member.companyId === companyId &&
            member.userId === userId &&
            isActiveMember(member)
        ) ?? null
      );
    },

    async findMemberById(memberId: string): Promise<CompanyMemberRecord | null> {
      return membersById.get(memberId) ?? null;
    },

    async listActiveMembers(companyId: string): Promise<CompanyMemberRecord[]> {
      return [...membersById.values()].filter(
        (member) => member.companyId === companyId && isActiveMember(member)
      );
    },

    async getCompany(companyId: string): Promise<CompanyRecord | null> {
      const company = companiesById.get(companyId);
      return isActiveCompany(company) ? company : null;
    },

    async updateMemberRole(
      member: CompanyMemberRecord,
      role: InvitationTargetRoleInput,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      member.role = role;
      member.updatedAt = now;
      return member;
    },

    async removeMember(
      member: CompanyMemberRecord,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      member.removedAt = now;
      member.updatedAt = now;
      return member;
    },

    async createMemberFromInvitation(
      invitation: InvitationRecord,
      user: AuthenticatedUser,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      const member: CompanyMemberRecord = {
        id: randomUUID(),
        companyId: invitation.companyId,
        userId: user.id,
        phone: user.phone,
        role: invitation.role,
        joinedAt: now,
        removedAt: null,
        createdAt: now,
        updatedAt: now
      };

      membersById.set(member.id, member);
      invitation.status = InvitationStatus.ACCEPTED;
      invitation.acceptedAt = now;
      invitation.updatedAt = now;
      return member;
    },

    async createInvitation(
      input: {
        companyId: string;
        phone: string;
        role: InvitationTargetRoleInput;
        invitedByUserId: string;
        expiresAt?: Date;
      },
      now = new Date()
    ): Promise<InvitationRecord> {
      const invitation: InvitationRecord = {
        id: randomUUID(),
        companyId: input.companyId,
        phone: input.phone,
        role: input.role,
        status: InvitationStatus.PENDING,
        invitedByUserId: input.invitedByUserId,
        expiresAt: input.expiresAt ?? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
        createdAt: now,
        updatedAt: now
      };
      const companyName = companiesById.get(input.companyId)?.name;

      if (companyName) {
        invitation.companyName = companyName;
      }

      invitationsById.set(invitation.id, invitation);
      return invitation;
    },

    async findInvitationById(invitationId: string): Promise<InvitationRecord | null> {
      const invitation = invitationsById.get(invitationId);
      return invitation ? withCompanyName(invitation) : null;
    },

    async findPendingInvitation(
      companyId: string,
      phone: string
    ): Promise<InvitationRecord | null> {
      const invitation =
        [...invitationsById.values()].find(
          (candidate) =>
            candidate.companyId === companyId &&
            candidate.phone === phone &&
            candidate.status === InvitationStatus.PENDING
        ) ?? null;

      return invitation ? withCompanyName(invitation) : null;
    },

    async listInvitationsForCompany(companyId: string): Promise<InvitationRecord[]> {
      return [...invitationsById.values()]
        .filter((invitation) => invitation.companyId === companyId)
        .map((invitation) => withCompanyName(invitation));
    },

    async listPendingInvitationsForPhone(
      phone: string,
      now = new Date()
    ): Promise<InvitationRecord[]> {
      return [...invitationsById.values()]
        .filter(
          (invitation) =>
            invitation.phone === phone &&
            invitation.status === InvitationStatus.PENDING &&
            invitation.expiresAt > now
        )
        .map((invitation) => withCompanyName(invitation));
    },

    async expireInvitation(invitation: InvitationRecord, now = new Date()): Promise<void> {
      const stored = invitationsById.get(invitation.id);

      if (stored) {
        stored.status = InvitationStatus.EXPIRED;
        stored.updatedAt = now;
      }

      invitation.status = InvitationStatus.EXPIRED;
      invitation.updatedAt = now;
    },

    toPublicCompany,
    toPublicMember,
    toPublicInvitation,

    async resetForTests(): Promise<void> {
      companiesById.clear();
      membersById.clear();
      invitationsById.clear();
    }
  };
}

export function createPostgresCompanyRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): CompanyRepository {
  const db = client.db;

  async function findJoinedMember(
    whereClause: ReturnType<typeof and>
  ): Promise<CompanyMemberRecord | null> {
    const rows = await db
      .select({
        member: companyMembersTable,
        user: usersTable
      })
      .from(companyMembersTable)
      .innerJoin(usersTable, eq(companyMembersTable.userId, usersTable.id))
      .where(whereClause)
      .limit(1);
    const row = rows[0];

    return row ? mapMember(row.member, row.user.phone) : null;
  }

  async function listJoinedInvitations(
    whereClause: ReturnType<typeof and>
  ): Promise<InvitationRecord[]> {
    const rows = await db
      .select({
        invitation: invitationsTable,
        company: companiesTable
      })
      .from(invitationsTable)
      .innerJoin(companiesTable, eq(invitationsTable.companyId, companiesTable.id))
      .where(whereClause);

    return rows.map((row) => mapInvitation(row.invitation, row.company.name));
  }

  return {
    async createCompany(
      name: string,
      owner: AuthenticatedUser,
      now = new Date()
    ): Promise<{ company: CompanyRecord; member: CompanyMemberRecord }> {
      return db.transaction(async (tx) => {
        const companyId = randomUUID();
        const memberId = randomUUID();
        const [companyRow] = await tx
          .insert(companiesTable)
          .values({
            id: companyId,
            name,
            ownerUserId: owner.id,
            createdAt: now,
            updatedAt: now,
            deletedAt: null
          })
          .returning();
        const [memberRow] = await tx
          .insert(companyMembersTable)
          .values({
            id: memberId,
            companyId,
            userId: owner.id,
            role: Role.MAIN_BOSS,
            joinedAt: now,
            removedAt: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null
          })
          .returning();

        if (!companyRow || !memberRow) {
          throw new Error("Failed to create company");
        }

        return {
          company: mapCompany(companyRow),
          member: mapMember(memberRow, owner.phone)
        };
      });
    },

    async hasActiveMembershipForUser(userId: string): Promise<boolean> {
      const rows = await db
        .select({ id: companyMembersTable.id })
        .from(companyMembersTable)
        .innerJoin(companiesTable, eq(companyMembersTable.companyId, companiesTable.id))
        .where(
          and(
            eq(companyMembersTable.userId, userId),
            isNull(companyMembersTable.removedAt),
            isNull(companyMembersTable.deletedAt),
            isNull(companiesTable.deletedAt)
          )
        )
        .limit(1);

      return rows.length > 0;
    },

    async findActiveMembershipByUserId(
      userId: string
    ): Promise<CompanyMemberRecord | null> {
      const rows = await db
        .select({
          member: companyMembersTable,
          user: usersTable,
          company: companiesTable
        })
        .from(companyMembersTable)
        .innerJoin(usersTable, eq(companyMembersTable.userId, usersTable.id))
        .innerJoin(companiesTable, eq(companyMembersTable.companyId, companiesTable.id))
        .where(
          and(
            eq(companyMembersTable.userId, userId),
            isNull(companyMembersTable.removedAt),
            isNull(companyMembersTable.deletedAt),
            isNull(companiesTable.deletedAt)
          )
        )
        .limit(1);
      const row = rows[0];

      return row ? mapMember(row.member, row.user.phone) : null;
    },

    async findActiveMember(
      companyId: string,
      userId: string
    ): Promise<CompanyMemberRecord | null> {
      return findJoinedMember(
        and(
          eq(companyMembersTable.companyId, companyId),
          eq(companyMembersTable.userId, userId),
          isNull(companyMembersTable.removedAt),
          isNull(companyMembersTable.deletedAt)
        )
      );
    },

    async findMemberById(memberId: string): Promise<CompanyMemberRecord | null> {
      return findJoinedMember(
        and(eq(companyMembersTable.id, memberId), isNull(companyMembersTable.deletedAt))
      );
    },

    async listActiveMembers(companyId: string): Promise<CompanyMemberRecord[]> {
      const rows = await db
        .select({
          member: companyMembersTable,
          user: usersTable
        })
        .from(companyMembersTable)
        .innerJoin(usersTable, eq(companyMembersTable.userId, usersTable.id))
        .where(
          and(
            eq(companyMembersTable.companyId, companyId),
            isNull(companyMembersTable.removedAt),
            isNull(companyMembersTable.deletedAt)
          )
        );

      return rows.map((row) => mapMember(row.member, row.user.phone));
    },

    async getCompany(companyId: string): Promise<CompanyRecord | null> {
      const rows = await db
        .select()
        .from(companiesTable)
        .where(and(eq(companiesTable.id, companyId), isNull(companiesTable.deletedAt)))
        .limit(1);
      const row = rows[0];

      return row ? mapCompany(row) : null;
    },

    async updateMemberRole(
      member: CompanyMemberRecord,
      role: InvitationTargetRoleInput,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      const [updated] = await db
        .update(companyMembersTable)
        .set({
          role,
          updatedAt: now,
          serverVersion: sql`${companyMembersTable.serverVersion} + 1`
        })
        .where(eq(companyMembersTable.id, member.id))
        .returning();

      if (!updated) {
        throw new Error("Failed to update member role");
      }

      return mapMember(updated, member.phone);
    },

    async removeMember(
      member: CompanyMemberRecord,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      const [updated] = await db
        .update(companyMembersTable)
        .set({
          removedAt: now,
          updatedAt: now,
          serverVersion: sql`${companyMembersTable.serverVersion} + 1`
        })
        .where(eq(companyMembersTable.id, member.id))
        .returning();

      if (!updated) {
        throw new Error("Failed to remove member");
      }

      return mapMember(updated, member.phone);
    },

    async createMemberFromInvitation(
      invitation: InvitationRecord,
      user: AuthenticatedUser,
      now = new Date()
    ): Promise<CompanyMemberRecord> {
      return db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(companyMembersTable)
          .where(
            and(
              eq(companyMembersTable.companyId, invitation.companyId),
              eq(companyMembersTable.userId, user.id)
            )
          )
          .limit(1);
        const existing = existingRows[0];
        const memberId = existing?.id ?? randomUUID();
        const [memberRow] = existing
          ? await tx
              .update(companyMembersTable)
              .set({
                role: invitation.role,
                joinedAt: now,
                removedAt: null,
                deletedAt: null,
                updatedAt: now,
                serverVersion: sql`${companyMembersTable.serverVersion} + 1`
              })
              .where(eq(companyMembersTable.id, existing.id))
              .returning()
          : await tx
              .insert(companyMembersTable)
              .values({
                id: memberId,
                companyId: invitation.companyId,
                userId: user.id,
                role: invitation.role,
                joinedAt: now,
                removedAt: null,
                createdAt: now,
                updatedAt: now,
                deletedAt: null
              })
              .returning();

        const [invitationRow] = await tx
          .update(invitationsTable)
          .set({
            status: InvitationStatus.ACCEPTED,
            acceptedAt: now,
            updatedAt: now,
            serverVersion: sql`${invitationsTable.serverVersion} + 1`
          })
          .where(eq(invitationsTable.id, invitation.id))
          .returning();

        if (!memberRow || !invitationRow) {
          throw new Error("Failed to accept invitation");
        }

        invitation.status = InvitationStatus.ACCEPTED;
        invitation.acceptedAt = now;
        invitation.updatedAt = now;

        return mapMember(memberRow, user.phone);
      });
    },

    async createInvitation(
      input: {
        companyId: string;
        phone: string;
        role: InvitationTargetRoleInput;
        invitedByUserId: string;
        expiresAt?: Date;
      },
      now = new Date()
    ): Promise<InvitationRecord> {
      const [invitationRow] = await db
        .insert(invitationsTable)
        .values({
          id: randomUUID(),
          companyId: input.companyId,
          phone: input.phone,
          role: input.role,
          status: InvitationStatus.PENDING,
          invitedByUserId: input.invitedByUserId,
          expiresAt:
            input.expiresAt ?? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
          acceptedAt: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null
        })
        .returning();

      if (!invitationRow) {
        throw new Error("Failed to create invitation");
      }

      const companyRows = await db
        .select()
        .from(companiesTable)
        .where(and(eq(companiesTable.id, input.companyId), isNull(companiesTable.deletedAt)))
        .limit(1);
      const company = companyRows[0];

      return mapInvitation(invitationRow, company?.name);
    },

    async findInvitationById(invitationId: string): Promise<InvitationRecord | null> {
      const rows = await listJoinedInvitations(
        and(eq(invitationsTable.id, invitationId), isNull(invitationsTable.deletedAt))
      );

      return rows[0] ?? null;
    },

    async findPendingInvitation(
      companyId: string,
      phone: string
    ): Promise<InvitationRecord | null> {
      const rows = await listJoinedInvitations(
        and(
          eq(invitationsTable.companyId, companyId),
          eq(invitationsTable.phone, phone),
          eq(invitationsTable.status, InvitationStatus.PENDING),
          isNull(invitationsTable.deletedAt)
        )
      );

      return rows[0] ?? null;
    },

    async listInvitationsForCompany(companyId: string): Promise<InvitationRecord[]> {
      return listJoinedInvitations(
        and(eq(invitationsTable.companyId, companyId), isNull(invitationsTable.deletedAt))
      );
    },

    async listPendingInvitationsForPhone(
      phone: string,
      now = new Date()
    ): Promise<InvitationRecord[]> {
      return listJoinedInvitations(
        and(
          eq(invitationsTable.phone, phone),
          eq(invitationsTable.status, InvitationStatus.PENDING),
          gt(invitationsTable.expiresAt, now),
          isNull(invitationsTable.deletedAt),
          isNull(companiesTable.deletedAt)
        )
      );
    },

    async expireInvitation(invitation: InvitationRecord, now = new Date()): Promise<void> {
      await db
        .update(invitationsTable)
        .set({
          status: InvitationStatus.EXPIRED,
          updatedAt: now,
          serverVersion: sql`${invitationsTable.serverVersion} + 1`
        })
        .where(eq(invitationsTable.id, invitation.id));

      invitation.status = InvitationStatus.EXPIRED;
      invitation.updatedAt = now;
    },

    toPublicCompany,
    toPublicMember,
    toPublicInvitation,

    async resetForTests(): Promise<void> {
      await db.delete(backupMetadata);
        await db.delete(syncConflicts);
        await db.delete(syncOperations);
        await db.delete(workLogAuditEvents);
        await db.delete(workLogs);
      await db.delete(workers);
      await db.delete(invitationsTable);
      await db.delete(companyMembersTable);
      await db.delete(companiesTable);
    }
  };
}

export function createDefaultCompanyRepository(): CompanyRepository {
  if (process.env.COMPANY_REPOSITORY_MODE === "postgres") {
    return createPostgresCompanyRepository();
  }

  return createCompanyRepository();
}

export const companiesRepository = createDefaultCompanyRepository();
