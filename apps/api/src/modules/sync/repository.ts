import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import {
  SyncStatus,
  type SyncMutationInput,
  type SyncMutationResultInput
} from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import { syncOperations as syncOperationsTable } from "../../db/schema.js";

type JsonRecord = Record<string, unknown>;

export type StoredSyncMutationResult = SyncMutationResultInput & {
  serverTime: string;
};

export type SyncRepository = {
  getProcessedResult(clientMutationId: string): Promise<StoredSyncMutationResult | null>;
  rememberResult(input: {
    currentUserId: string;
    mutation: SyncMutationInput;
    result: SyncMutationResultInput;
    serverTime: string;
  }): Promise<void>;
  resetForTests(): Promise<void>;
};

function toStoredSyncMutationResult(payload: unknown, serverTime: string): StoredSyncMutationResult | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const result = payload as Partial<SyncMutationResultInput>;

  if (
    typeof result.clientMutationId !== "string" ||
    typeof result.entityType !== "string" ||
    typeof result.entityId !== "string" ||
    typeof result.status !== "string"
  ) {
    return null;
  }

  return {
    ...(payload as SyncMutationResultInput),
    serverTime
  };
}

function mapRepositoryStatus(status: SyncMutationResultInput["status"]): SyncStatus {
  if (status === "FAILED") {
    return SyncStatus.FAILED;
  }

  if (status === "CONFLICT") {
    return SyncStatus.CONFLICT;
  }

  return SyncStatus.SYNCED;
}

export function createSyncRepository(): SyncRepository {
  const processedByClientMutationId = new Map<string, StoredSyncMutationResult>();

  return {
    async getProcessedResult(clientMutationId: string): Promise<StoredSyncMutationResult | null> {
      return processedByClientMutationId.get(clientMutationId) ?? null;
    },

    async rememberResult(input: {
      currentUserId: string;
      mutation: SyncMutationInput;
      result: SyncMutationResultInput;
      serverTime: string;
    }): Promise<void> {
      processedByClientMutationId.set(input.mutation.clientMutationId, {
        ...input.result,
        serverTime: input.serverTime
      });
    },

    async resetForTests(): Promise<void> {
      processedByClientMutationId.clear();
    }
  };
}

export function createPostgresSyncRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): SyncRepository {
  const db = client.db;

  return {
    async getProcessedResult(clientMutationId: string): Promise<StoredSyncMutationResult | null> {
      const [row] = await db
        .select()
        .from(syncOperationsTable)
        .where(eq(syncOperationsTable.clientMutationId, clientMutationId))
        .limit(1);

      if (!row?.resultPayload || !row.processedAt) {
        return null;
      }

      return (
        toStoredSyncMutationResult(row.resultPayload, row.processedAt.toISOString()) ?? null
      );
    },

    async rememberResult(input: {
      currentUserId: string;
      mutation: SyncMutationInput;
      result: SyncMutationResultInput;
      serverTime: string;
    }): Promise<void> {
      const processedAt = new Date(input.serverTime);
      const payload = input.result as JsonRecord;

      await db
        .insert(syncOperationsTable)
        .values({
          id: randomUUID(),
          clientMutationId: input.mutation.clientMutationId,
          companyId: input.mutation.companyId,
          userId: input.currentUserId,
          entityType: input.mutation.entityType,
          entityId: input.mutation.entityId,
          operation: input.mutation.operation,
          payload: input.mutation.payload as JsonRecord,
          baseServerVersion: input.mutation.baseServerVersion ?? null,
          status: mapRepositoryStatus(input.result.status),
          errorMessage: input.result.errorMessage ?? null,
          resultPayload: payload,
          processedAt,
          createdAt: processedAt,
          updatedAt: processedAt
        })
        .onConflictDoUpdate({
          target: syncOperationsTable.clientMutationId,
          set: {
            companyId: input.mutation.companyId,
            userId: input.currentUserId,
            entityType: input.mutation.entityType,
            entityId: input.mutation.entityId,
            operation: input.mutation.operation,
            payload: input.mutation.payload as JsonRecord,
            baseServerVersion: input.mutation.baseServerVersion ?? null,
            status: mapRepositoryStatus(input.result.status),
            errorMessage: input.result.errorMessage ?? null,
            resultPayload: payload,
            processedAt,
            updatedAt: processedAt
          }
        });
    },

    async resetForTests(): Promise<void> {
      await db.delete(syncOperationsTable);
    }
  };
}

export function createDefaultSyncRepository(): SyncRepository {
  if (process.env.BUSINESS_REPOSITORY_MODE === "postgres") {
    return createPostgresSyncRepository();
  }

  return createSyncRepository();
}

export const syncRepository = createDefaultSyncRepository();
