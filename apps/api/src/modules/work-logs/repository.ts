import { randomUUID } from "node:crypto";

import { and, desc, eq, gt, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";

import type { WorkUnit } from "@worklog/shared";
import type { WorkLogAuditSyncMetaInput } from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import {
  workLogAuditEvents as workLogAuditEventsTable,
  workLogs as workLogsTable
} from "../../db/schema.js";

export type WorkLogAuditValue = {
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
};

export type WorkLogAuditRecord = {
  id: string;
  companyId: string;
  workLogId: string;
  batchId: string | null;
  operatorId: string;
  targetWorkerId: string;
  workDate: string;
  operationType: "CREATE" | "UPDATE" | "DELETE";
  beforeValue: WorkLogAuditValue | null;
  afterValue: WorkLogAuditValue | null;
  reason: string | null;
  createdAt: Date;
};

export type PublicWorkLogAuditEvent = Omit<WorkLogAuditRecord, "createdAt"> & {
  createdAt: string;
};

export type WorkLogRecord = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  serverVersion: number;
};

export type PublicWorkLog = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  serverVersion: number;
};

export type SyncedWorkLogInput = {
  id: string;
  companyId: string;
  workerId: string;
  workDate: string;
  workUnit: WorkUnit;
  remark: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type WorkLogsRepository = {
  createWorkLog(
    input: {
      companyId: string;
      workerId: string;
      workDate: string;
      workUnit: WorkUnit;
      remark: string | null;
      currentUserId: string;
      correctionReason: string | null;
      batchId?: string | null;
      auditEventId?: string;
    },
    now?: Date
  ): Promise<WorkLogRecord>;
  updateWorkLog(
    workLog: WorkLogRecord,
    input: {
      workDate?: string;
      workUnit?: WorkUnit;
      remark?: string | null;
      currentUserId: string;
      correctionReason: string;
      auditEventId?: string;
    },
    now?: Date
  ): Promise<WorkLogRecord>;
  softDeleteWorkLog(
    workLog: WorkLogRecord,
    currentUserId: string,
    correctionReason: string,
    auditEventId?: string,
    now?: Date
  ): Promise<WorkLogRecord>;
  findWorkLogById(workLogId: string): Promise<WorkLogRecord | null>;
  createWorkLogFromSync(
    input: SyncedWorkLogInput & { auditEvent: WorkLogAuditSyncMetaInput },
    now?: Date
  ): Promise<WorkLogRecord>;
  updateWorkLogFromSync(
    workLog: WorkLogRecord,
    input: Partial<SyncedWorkLogInput> & {
      auditEvent?: WorkLogAuditSyncMetaInput;
    },
    now?: Date
  ): Promise<WorkLogRecord>;
  findActiveByWorkerDate(
    workerId: string,
    workDate: string,
    excludeWorkLogId?: string
  ): Promise<WorkLogRecord | null>;
  listCompanyWorkLogs(input: {
    companyId: string;
    workerId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<WorkLogRecord[]>;
  listCompanyWorkLogsForSync(companyId: string, since?: Date): Promise<WorkLogRecord[]>;
  listCompanyWorkLogAuditEvents(
    companyId: string,
    since?: Date,
    workerIds?: readonly string[]
  ): Promise<WorkLogAuditRecord[]>;
  listWorkLogAuditEvents(companyId: string, workerId?: string): Promise<WorkLogAuditRecord[]>;
  replaceCompanyAuditEvents(
    companyId: string,
    events: readonly WorkLogAuditRecord[]
  ): Promise<void>;
  toPublicWorkLog(workLog: WorkLogRecord): PublicWorkLog;
  toPublicWorkLogAuditEvent(event: WorkLogAuditRecord): PublicWorkLogAuditEvent;
  resetForTests(): Promise<void>;
};

function auditValue(workLog: WorkLogRecord): WorkLogAuditValue {
  return {
    workDate: workLog.workDate,
    workUnit: workLog.workUnit,
    remark: workLog.remark
  };
}

function createAuditRecord(input: {
  id?: string | undefined;
  companyId: string;
  workLogId: string;
  batchId?: string | null | undefined;
  operatorId: string;
  targetWorkerId: string;
  workDate: string;
  operationType: WorkLogAuditRecord["operationType"];
  beforeValue: WorkLogAuditValue | null;
  afterValue: WorkLogAuditValue | null;
  reason: string | null;
  now: Date;
}): WorkLogAuditRecord {
  return {
    id: input.id ?? randomUUID(),
    companyId: input.companyId,
    workLogId: input.workLogId,
    batchId: input.batchId ?? null,
    operatorId: input.operatorId,
    targetWorkerId: input.targetWorkerId,
    workDate: input.workDate,
    operationType: input.operationType,
    beforeValue: input.beforeValue,
    afterValue: input.afterValue,
    reason: input.reason,
    createdAt: input.now
  };
}

function toPublicWorkLogAuditEvent(event: WorkLogAuditRecord): PublicWorkLogAuditEvent {
  return {
    ...event,
    createdAt: event.createdAt.toISOString()
  };
}

function mapAuditEvent(
  row: typeof workLogAuditEventsTable.$inferSelect
): WorkLogAuditRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    workLogId: row.workLogId,
    batchId: row.batchId,
    operatorId: row.operatorId,
    targetWorkerId: row.targetWorkerId,
    workDate: row.workDate,
    operationType: row.operationType,
    beforeValue: row.beforeValue as WorkLogAuditValue | null,
    afterValue: row.afterValue as WorkLogAuditValue | null,
    reason: row.reason,
    createdAt: row.createdAt
  };
}

async function insertAuditEvent(
  tx: Parameters<Parameters<ApiDatabaseClient["db"]["transaction"]>[0]>[0],
  event: WorkLogAuditRecord
): Promise<void> {
  await tx.insert(workLogAuditEventsTable).values({
    ...event,
    createdAt: event.createdAt
  });
}

function toPublicWorkLog(workLog: WorkLogRecord): PublicWorkLog {
  return {
    id: workLog.id,
    companyId: workLog.companyId,
    workerId: workLog.workerId,
    workDate: workLog.workDate,
    workUnit: workLog.workUnit,
    remark: workLog.remark,
    createdBy: workLog.createdBy,
    updatedBy: workLog.updatedBy,
    createdAt: workLog.createdAt.toISOString(),
    updatedAt: workLog.updatedAt.toISOString(),
    deletedAt: workLog.deletedAt?.toISOString() ?? null,
    serverVersion: workLog.serverVersion
  };
}

function mapWorkLog(row: typeof workLogsTable.$inferSelect): WorkLogRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    workerId: row.workerId,
    workDate: row.workDate,
    workUnit: row.workUnit,
    remark: row.remark,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    serverVersion: row.serverVersion
  };
}

function requireReturnedRow<T>(row: T | undefined, operation: string): T {
  if (!row) {
    throw new Error(`${operation} did not return a row`);
  }

  return row;
}

export function createWorkLogsRepository(): WorkLogsRepository {
  const workLogsById = new Map<string, WorkLogRecord>();
  const auditEventsById = new Map<string, WorkLogAuditRecord>();

  return {
    async createWorkLog(
      input: {
        companyId: string;
        workerId: string;
        workDate: string;
        workUnit: WorkUnit;
        remark: string | null;
        currentUserId: string;
        correctionReason: string | null;
        batchId?: string | null;
        auditEventId?: string;
      },
      now = new Date()
    ): Promise<WorkLogRecord> {
      const workLog: WorkLogRecord = {
        id: randomUUID(),
        companyId: input.companyId,
        workerId: input.workerId,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark,
        createdBy: input.currentUserId,
        updatedBy: input.currentUserId,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        serverVersion: 1
      };

      workLogsById.set(workLog.id, workLog);
      const event = createAuditRecord({
        id: input.auditEventId,
        companyId: workLog.companyId,
        workLogId: workLog.id,
        batchId: input.batchId,
        operatorId: input.currentUserId,
        targetWorkerId: workLog.workerId,
        workDate: workLog.workDate,
        operationType: "CREATE",
        beforeValue: null,
        afterValue: auditValue(workLog),
        reason: input.correctionReason,
        now
      });
      auditEventsById.set(event.id, event);
      return workLog;
    },

    async updateWorkLog(
      workLog: WorkLogRecord,
      input: {
        workDate?: string;
        workUnit?: WorkUnit;
        remark?: string | null;
        currentUserId: string;
        correctionReason: string;
        auditEventId?: string;
      },
      now = new Date()
    ): Promise<WorkLogRecord> {
      const beforeValue = auditValue(workLog);
      if (input.workDate !== undefined) {
        workLog.workDate = input.workDate;
      }

      if (input.workUnit !== undefined) {
        workLog.workUnit = input.workUnit;
      }

      if (input.remark !== undefined) {
        workLog.remark = input.remark;
      }

      workLog.updatedBy = input.currentUserId;
      workLog.updatedAt = now;
      workLog.serverVersion += 1;
      const event = createAuditRecord({
        id: input.auditEventId,
        companyId: workLog.companyId,
        workLogId: workLog.id,
        operatorId: input.currentUserId,
        targetWorkerId: workLog.workerId,
        workDate: workLog.workDate,
        operationType: "UPDATE",
        beforeValue,
        afterValue: auditValue(workLog),
        reason: input.correctionReason,
        now
      });
      auditEventsById.set(event.id, event);
      return workLog;
    },

    async softDeleteWorkLog(
      workLog: WorkLogRecord,
      currentUserId: string,
      correctionReason: string,
      auditEventId?: string,
      now = new Date()
    ): Promise<WorkLogRecord> {
      const beforeValue = auditValue(workLog);
      workLog.deletedAt = now;
      workLog.updatedAt = now;
      workLog.updatedBy = currentUserId;
      workLog.serverVersion += 1;
      const event = createAuditRecord({
        id: auditEventId,
        companyId: workLog.companyId,
        workLogId: workLog.id,
        operatorId: currentUserId,
        targetWorkerId: workLog.workerId,
        workDate: workLog.workDate,
        operationType: "DELETE",
        beforeValue,
        afterValue: null,
        reason: correctionReason,
        now
      });
      auditEventsById.set(event.id, event);
      return workLog;
    },

    async findWorkLogById(workLogId: string): Promise<WorkLogRecord | null> {
      return workLogsById.get(workLogId) ?? null;
    },

    async createWorkLogFromSync(
      input: SyncedWorkLogInput & { auditEvent: WorkLogAuditSyncMetaInput },
      now = new Date()
    ): Promise<WorkLogRecord> {
      const workLog: WorkLogRecord = {
        id: input.id,
        companyId: input.companyId,
        workerId: input.workerId,
        workDate: input.workDate,
        workUnit: input.workUnit,
        remark: input.remark,
        createdBy: input.createdBy,
        updatedBy: input.updatedBy,
        createdAt: input.createdAt,
        updatedAt: now,
        deletedAt: input.deletedAt,
        serverVersion: 1
      };

      workLogsById.set(workLog.id, workLog);
      const event = createAuditRecord({
        id: input.auditEvent.id,
        companyId: workLog.companyId,
        workLogId: workLog.id,
        batchId: input.auditEvent.batchId,
        operatorId: input.createdBy,
        targetWorkerId: workLog.workerId,
        workDate: workLog.workDate,
        operationType: "CREATE",
        beforeValue: null,
        afterValue: auditValue(workLog),
        reason: input.auditEvent.reason ?? null,
        now
      });
      auditEventsById.set(event.id, event);
      return workLog;
    },

    async updateWorkLogFromSync(
      workLog: WorkLogRecord,
      input: Partial<SyncedWorkLogInput> & { auditEvent?: WorkLogAuditSyncMetaInput },
      now = new Date()
    ): Promise<WorkLogRecord> {
      const beforeValue = auditValue(workLog);
      const isDelete = input.deletedAt !== undefined && input.deletedAt !== null;
      if (input.workDate !== undefined) {
        workLog.workDate = input.workDate;
      }

      if (input.workUnit !== undefined) {
        workLog.workUnit = input.workUnit;
      }

      if (input.remark !== undefined) {
        workLog.remark = input.remark;
      }

      if (input.deletedAt !== undefined) {
        workLog.deletedAt = input.deletedAt;
      }

      workLog.updatedBy = input.updatedBy ?? workLog.updatedBy;
      workLog.updatedAt = now;
      workLog.serverVersion += 1;
      if (input.auditEvent) {
        const event = createAuditRecord({
          id: input.auditEvent.id,
          companyId: workLog.companyId,
          workLogId: workLog.id,
          batchId: input.auditEvent.batchId,
          operatorId: input.updatedBy ?? workLog.updatedBy,
          targetWorkerId: workLog.workerId,
          workDate: workLog.workDate,
          operationType: isDelete ? "DELETE" : "UPDATE",
          beforeValue,
          afterValue: isDelete ? null : auditValue(workLog),
          reason: input.auditEvent.reason ?? null,
          now
        });
        auditEventsById.set(event.id, event);
      }
      return workLog;
    },

    async findActiveByWorkerDate(
      workerId: string,
      workDate: string,
      excludeWorkLogId?: string
    ): Promise<WorkLogRecord | null> {
      return (
        [...workLogsById.values()].find(
          (workLog) =>
            workLog.workerId === workerId &&
            workLog.workDate === workDate &&
            !workLog.deletedAt &&
            workLog.id !== excludeWorkLogId
        ) ?? null
      );
    },

    async listCompanyWorkLogs(input: {
      companyId: string;
      workerId?: string;
      startDate?: string;
      endDate?: string;
    }): Promise<WorkLogRecord[]> {
      return [...workLogsById.values()]
        .filter((workLog) => workLog.companyId === input.companyId && !workLog.deletedAt)
        .filter((workLog) => !input.workerId || workLog.workerId === input.workerId)
        .filter((workLog) => !input.startDate || workLog.workDate >= input.startDate)
        .filter((workLog) => !input.endDate || workLog.workDate <= input.endDate)
        .sort((left, right) => right.workDate.localeCompare(left.workDate));
    },

    async listCompanyWorkLogsForSync(
      companyId: string,
      since?: Date
    ): Promise<WorkLogRecord[]> {
      return [...workLogsById.values()]
        .filter((workLog) => workLog.companyId === companyId)
        .filter((workLog) => !since || workLog.updatedAt > since)
        .sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
    },

    async listCompanyWorkLogAuditEvents(
      companyId: string,
      since?: Date,
      workerIds?: readonly string[]
    ): Promise<WorkLogAuditRecord[]> {
      if (workerIds && workerIds.length === 0) {
        return [];
      }
      const visibleIds = workerIds ? new Set(workerIds) : null;
      return [...auditEventsById.values()]
        .filter((event) => event.companyId === companyId)
        .filter((event) => !since || event.createdAt > since)
        .filter((event) => !visibleIds || visibleIds.has(event.targetWorkerId))
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
    },

    async listWorkLogAuditEvents(
      companyId: string,
      workerId?: string
    ): Promise<WorkLogAuditRecord[]> {
      return [...auditEventsById.values()]
        .filter((event) => event.companyId === companyId)
        .filter((event) => !workerId || event.targetWorkerId === workerId)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    },

    async replaceCompanyAuditEvents(
      companyId: string,
      events: readonly WorkLogAuditRecord[]
    ): Promise<void> {
      for (const [id, event] of auditEventsById) {
        if (event.companyId === companyId) {
          auditEventsById.delete(id);
        }
      }
      for (const event of events) {
        auditEventsById.set(event.id, event);
      }
    },

    toPublicWorkLog,
    toPublicWorkLogAuditEvent,

    async resetForTests(): Promise<void> {
      workLogsById.clear();
      auditEventsById.clear();
    }
  };
}

export function createPostgresWorkLogsRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): WorkLogsRepository {
  const db = client.db;

  return {
    async createWorkLog(
      input: {
        companyId: string;
        workerId: string;
        workDate: string;
        workUnit: WorkUnit;
        remark: string | null;
        currentUserId: string;
        correctionReason: string | null;
        batchId?: string | null;
        auditEventId?: string;
      },
      now = new Date()
    ): Promise<WorkLogRecord> {
      const id = randomUUID();
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(workLogsTable)
          .values({
            id,
            companyId: input.companyId,
            workerId: input.workerId,
            workDate: input.workDate,
            workUnit: input.workUnit,
            remark: input.remark,
            createdBy: input.currentUserId,
            updatedBy: input.currentUserId,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            serverVersion: 1
          })
          .returning();
        const workLog = mapWorkLog(requireReturnedRow(row, "createWorkLog"));
        await insertAuditEvent(
          tx,
          createAuditRecord({
            id: input.auditEventId,
            companyId: workLog.companyId,
            workLogId: workLog.id,
            batchId: input.batchId,
            operatorId: input.currentUserId,
            targetWorkerId: workLog.workerId,
            workDate: workLog.workDate,
            operationType: "CREATE",
            beforeValue: null,
            afterValue: auditValue(workLog),
            reason: input.correctionReason,
            now
          })
        );
        return workLog;
      });
    },

    async updateWorkLog(
      workLog: WorkLogRecord,
      input: {
        workDate?: string;
        workUnit?: WorkUnit;
        remark?: string | null;
        currentUserId: string;
        correctionReason: string;
        auditEventId?: string;
      },
      now = new Date()
    ): Promise<WorkLogRecord> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(workLogsTable)
          .set({
            workDate: input.workDate ?? workLog.workDate,
            workUnit: input.workUnit ?? workLog.workUnit,
            remark: input.remark !== undefined ? input.remark : workLog.remark,
            updatedBy: input.currentUserId,
            updatedAt: now,
            serverVersion: sql`${workLogsTable.serverVersion} + 1`
          })
          .where(eq(workLogsTable.id, workLog.id))
          .returning();
        const updated = mapWorkLog(requireReturnedRow(row, "updateWorkLog"));
        await insertAuditEvent(
          tx,
          createAuditRecord({
            id: input.auditEventId,
            companyId: updated.companyId,
            workLogId: updated.id,
            operatorId: input.currentUserId,
            targetWorkerId: updated.workerId,
            workDate: updated.workDate,
            operationType: "UPDATE",
            beforeValue: auditValue(workLog),
            afterValue: auditValue(updated),
            reason: input.correctionReason,
            now
          })
        );
        return updated;
      });
    },

    async softDeleteWorkLog(
      workLog: WorkLogRecord,
      currentUserId: string,
      correctionReason: string,
      auditEventId?: string,
      now = new Date()
    ): Promise<WorkLogRecord> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(workLogsTable)
          .set({
            deletedAt: now,
            updatedBy: currentUserId,
            updatedAt: now,
            serverVersion: sql`${workLogsTable.serverVersion} + 1`
          })
          .where(eq(workLogsTable.id, workLog.id))
          .returning();
        const deleted = mapWorkLog(requireReturnedRow(row, "softDeleteWorkLog"));
        await insertAuditEvent(
          tx,
          createAuditRecord({
            id: auditEventId,
            companyId: deleted.companyId,
            workLogId: deleted.id,
            operatorId: currentUserId,
            targetWorkerId: deleted.workerId,
            workDate: deleted.workDate,
            operationType: "DELETE",
            beforeValue: auditValue(workLog),
            afterValue: null,
            reason: correctionReason,
            now
          })
        );
        return deleted;
      });
    },

    async findWorkLogById(workLogId: string): Promise<WorkLogRecord | null> {
      const [row] = await db
        .select()
        .from(workLogsTable)
        .where(eq(workLogsTable.id, workLogId))
        .limit(1);

      return row ? mapWorkLog(row) : null;
    },

    async createWorkLogFromSync(
      input: SyncedWorkLogInput & { auditEvent: WorkLogAuditSyncMetaInput },
      now = new Date()
    ): Promise<WorkLogRecord> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(workLogsTable)
          .values({
            id: input.id,
            companyId: input.companyId,
            workerId: input.workerId,
            workDate: input.workDate,
            workUnit: input.workUnit,
            remark: input.remark,
            createdBy: input.createdBy,
            updatedBy: input.updatedBy,
            createdAt: input.createdAt,
            updatedAt: now,
            deletedAt: input.deletedAt,
            serverVersion: 1
          })
          .returning();
        const workLog = mapWorkLog(requireReturnedRow(row, "createWorkLogFromSync"));
        await insertAuditEvent(
          tx,
          createAuditRecord({
            id: input.auditEvent.id,
            companyId: workLog.companyId,
            workLogId: workLog.id,
            batchId: input.auditEvent.batchId,
            operatorId: input.createdBy,
            targetWorkerId: workLog.workerId,
            workDate: workLog.workDate,
            operationType: "CREATE",
            beforeValue: null,
            afterValue: auditValue(workLog),
            reason: input.auditEvent.reason ?? null,
            now
          })
        );
        return workLog;
      });
    },

    async updateWorkLogFromSync(
      workLog: WorkLogRecord,
      input: Partial<SyncedWorkLogInput> & { auditEvent?: WorkLogAuditSyncMetaInput },
      now = new Date()
    ): Promise<WorkLogRecord> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(workLogsTable)
          .set({
            workDate: input.workDate ?? workLog.workDate,
            workUnit: input.workUnit ?? workLog.workUnit,
            remark: input.remark !== undefined ? input.remark : workLog.remark,
            deletedAt: input.deletedAt !== undefined ? input.deletedAt : workLog.deletedAt,
            updatedBy: input.updatedBy ?? workLog.updatedBy,
            updatedAt: now,
            serverVersion: sql`${workLogsTable.serverVersion} + 1`
          })
          .where(eq(workLogsTable.id, workLog.id))
          .returning();
        const updated = mapWorkLog(requireReturnedRow(row, "updateWorkLogFromSync"));
        if (input.auditEvent) {
          const isDelete = input.deletedAt !== undefined && input.deletedAt !== null;
          await insertAuditEvent(
            tx,
            createAuditRecord({
              id: input.auditEvent.id,
              companyId: updated.companyId,
              workLogId: updated.id,
              batchId: input.auditEvent.batchId,
              operatorId: input.updatedBy ?? workLog.updatedBy,
              targetWorkerId: updated.workerId,
              workDate: updated.workDate,
              operationType: isDelete ? "DELETE" : "UPDATE",
              beforeValue: auditValue(workLog),
              afterValue: isDelete ? null : auditValue(updated),
              reason: input.auditEvent.reason ?? null,
              now
            })
          );
        }
        return updated;
      });
    },

    async findActiveByWorkerDate(
      workerId: string,
      workDate: string,
      excludeWorkLogId?: string
    ): Promise<WorkLogRecord | null> {
      const clauses = [
        eq(workLogsTable.workerId, workerId),
        eq(workLogsTable.workDate, workDate),
        isNull(workLogsTable.deletedAt)
      ];

      if (excludeWorkLogId) {
        clauses.push(ne(workLogsTable.id, excludeWorkLogId));
      }

      const [row] = await db
        .select()
        .from(workLogsTable)
        .where(and(...clauses))
        .limit(1);

      return row ? mapWorkLog(row) : null;
    },

    async listCompanyWorkLogs(input: {
      companyId: string;
      workerId?: string;
      startDate?: string;
      endDate?: string;
    }): Promise<WorkLogRecord[]> {
      const clauses = [
        eq(workLogsTable.companyId, input.companyId),
        isNull(workLogsTable.deletedAt)
      ];

      if (input.workerId !== undefined) {
        clauses.push(eq(workLogsTable.workerId, input.workerId));
      }

      if (input.startDate !== undefined) {
        clauses.push(gte(workLogsTable.workDate, input.startDate));
      }

      if (input.endDate !== undefined) {
        clauses.push(lte(workLogsTable.workDate, input.endDate));
      }

      const rows = await db
        .select()
        .from(workLogsTable)
        .where(and(...clauses))
        .orderBy(desc(workLogsTable.workDate), desc(workLogsTable.updatedAt));

      return rows.map(mapWorkLog);
    },

    async listCompanyWorkLogsForSync(
      companyId: string,
      since?: Date
    ): Promise<WorkLogRecord[]> {
      const clauses = [eq(workLogsTable.companyId, companyId)];

      if (since) {
        clauses.push(gt(workLogsTable.updatedAt, since));
      }

      const rows = await db
        .select()
        .from(workLogsTable)
        .where(and(...clauses))
        .orderBy(workLogsTable.updatedAt);

      return rows.map(mapWorkLog);
    },

    async listCompanyWorkLogAuditEvents(
      companyId: string,
      since?: Date,
      workerIds?: readonly string[]
    ): Promise<WorkLogAuditRecord[]> {
      if (workerIds && workerIds.length === 0) {
        return [];
      }
      const clauses = [eq(workLogAuditEventsTable.companyId, companyId)];
      if (since) {
        clauses.push(gt(workLogAuditEventsTable.createdAt, since));
      }
      if (workerIds) {
        clauses.push(inArray(workLogAuditEventsTable.targetWorkerId, [...workerIds]));
      }
      const rows = await db
        .select()
        .from(workLogAuditEventsTable)
        .where(and(...clauses))
        .orderBy(workLogAuditEventsTable.createdAt);
      return rows.map(mapAuditEvent);
    },

    async listWorkLogAuditEvents(
      companyId: string,
      workerId?: string
    ): Promise<WorkLogAuditRecord[]> {
      const clauses = [eq(workLogAuditEventsTable.companyId, companyId)];
      if (workerId) {
        clauses.push(eq(workLogAuditEventsTable.targetWorkerId, workerId));
      }
      const rows = await db
        .select()
        .from(workLogAuditEventsTable)
        .where(and(...clauses))
        .orderBy(desc(workLogAuditEventsTable.createdAt));
      return rows.map(mapAuditEvent);
    },

    async replaceCompanyAuditEvents(
      companyId: string,
      events: readonly WorkLogAuditRecord[]
    ): Promise<void> {
      await db.transaction(async (tx) => {
        await tx
          .delete(workLogAuditEventsTable)
          .where(eq(workLogAuditEventsTable.companyId, companyId));
        for (const event of events) {
          await insertAuditEvent(tx, event);
        }
      });
    },

    toPublicWorkLog,
    toPublicWorkLogAuditEvent,

    async resetForTests(): Promise<void> {
      await db.delete(workLogAuditEventsTable);
      await db.delete(workLogsTable);
    }
  };
}

export function createDefaultWorkLogsRepository(): WorkLogsRepository {
  if (process.env.BUSINESS_REPOSITORY_MODE === "postgres") {
    return createPostgresWorkLogsRepository();
  }

  return createWorkLogsRepository();
}

export const workLogsRepository = createDefaultWorkLogsRepository();
