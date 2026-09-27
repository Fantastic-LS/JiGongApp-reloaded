import type { SyncPushRequestInput } from "@worklog/shared";

import { localSyncRepository } from "./localSyncRepository";
import { syncApi } from "./syncApi";
import type {
  LocalSyncConflict,
  SyncConflictResolution,
  SyncRunResult
} from "./types";

type RunSyncInput = {
  token: string;
  companyId: string;
};

export const syncService = {
  async runSync(input: RunSyncInput): Promise<SyncRunResult> {
    const operations = await localSyncRepository.listPushableOperations(
      input.companyId
    );
    let pushedCount = 0;

    if (operations.length > 0) {
      const pushRequest: SyncPushRequestInput = {
        companyId: input.companyId,
        mutations: operations.map(localSyncRepository.toPushMutation)
      };

      try {
        const pushResponse = await syncApi.push(input.token, pushRequest);
        await localSyncRepository.applyPushResults(
          operations,
          pushResponse.results
        );
        pushedCount = pushResponse.results.filter(
          (result) => result.status === "APPLIED" || result.status === "DUPLICATE"
        ).length;
      } catch (error) {
        await localSyncRepository.markOperationsNetworkFailed(
          operations,
          error instanceof Error ? error.message : "同步推送失败"
        );
        throw error;
      }
    }

    const lastPullCursor = await localSyncRepository.getLastPullCursor(
      input.companyId
    );
    const pullResponse = await syncApi.pull(input.token, {
      companyId: input.companyId,
      ...(lastPullCursor ? { since: lastPullCursor } : {})
    });
    const pullResult = await localSyncRepository.applyPull(
      input.companyId,
      pullResponse
    );
    const summary = await localSyncRepository.getSummary(input.companyId);

    return {
      pushedCount,
      pulledWorkers: pullResult.appliedWorkers,
      pulledWorkLogs: pullResult.appliedWorkLogs,
      failedCount: summary.failedCount,
      conflictCount: summary.conflictCount,
      lastSuccessfulSyncAt: summary.lastSuccessfulSyncAt
    };
  },

  getSummary(companyId: string) {
    return localSyncRepository.getSummary(companyId);
  },

  listConflicts(companyId: string): Promise<LocalSyncConflict[]> {
    return localSyncRepository.listUnresolvedConflicts(companyId);
  },

  resolveConflict(
    companyId: string,
    conflictId: string,
    resolution: SyncConflictResolution
  ): Promise<void> {
    return localSyncRepository.resolveConflict(companyId, conflictId, resolution);
  }
};
