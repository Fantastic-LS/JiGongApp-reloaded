import type { SyncMutationResultInput } from "@worklog/shared";

export type StoredSyncMutationResult = SyncMutationResultInput & {
  serverTime: string;
};

export type SyncRepository = ReturnType<typeof createSyncRepository>;

export function createSyncRepository() {
  const processedByClientMutationId = new Map<string, StoredSyncMutationResult>();

  return {
    getProcessedResult(clientMutationId: string): StoredSyncMutationResult | null {
      return processedByClientMutationId.get(clientMutationId) ?? null;
    },

    rememberResult(result: SyncMutationResultInput, serverTime: string): void {
      processedByClientMutationId.set(result.clientMutationId, {
        ...result,
        serverTime
      });
    },

    resetForTests(): void {
      processedByClientMutationId.clear();
    }
  };
}

export const syncRepository = createSyncRepository();
