import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import { AppState } from "react-native";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { isSessionInvalidationError } from "@/features/auth/sessionInvalidation";
import { useCompanyAccess } from "@/features/company/CompanyAccessContext";

import { subscribeToLocalMutations } from "./syncEvents";
import { syncService } from "./syncService";
import type {
  LocalSyncConflict,
  LocalSyncSummary,
  SyncConflictResolution,
  SyncRunResult
} from "./types";

type SyncConnectionState = "idle" | "syncing" | "error";
type SyncTrigger = "login" | "foreground" | "local_mutation" | "manual";

type SyncContextValue = {
  state: SyncConnectionState;
  summary: LocalSyncSummary | null;
  conflicts: LocalSyncConflict[];
  lastRunResult: SyncRunResult | null;
  errorMessage: string | null;
  refreshSummary(): Promise<void>;
  refreshConflicts(): Promise<void>;
  resolveConflict(
    conflictId: string,
    resolution: SyncConflictResolution
  ): Promise<void>;
  syncNow(trigger?: SyncTrigger): Promise<SyncRunResult | null>;
};

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: PropsWithChildren) {
  const auth = useAuthSession();
  const companyAccess = useCompanyAccess();
  const [state, setState] = useState<SyncConnectionState>("idle");
  const [summary, setSummary] = useState<LocalSyncSummary | null>(null);
  const [conflicts, setConflicts] = useState<LocalSyncConflict[]>([]);
  const [lastRunResult, setLastRunResult] = useState<SyncRunResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isRunningRef = useRef(false);
  const rerunRequestedRef = useRef(false);

  const companyId = companyAccess.company?.id ?? null;
  const canSync =
    auth.status === "authenticated" &&
    Boolean(auth.token) &&
    companyAccess.status === "ready" &&
    Boolean(companyId);

  const refreshSummary = useCallback(async () => {
    if (!companyId) {
      setSummary(null);
      return;
    }

    setSummary(await syncService.getSummary(companyId));
  }, [companyId]);

  const refreshConflicts = useCallback(async () => {
    if (!companyId) {
      setConflicts([]);
      return;
    }
    setConflicts(await syncService.listConflicts(companyId));
  }, [companyId]);

  const resolveConflict = useCallback(
    async (conflictId: string, resolution: SyncConflictResolution) => {
      if (!companyId) {
        throw new Error("当前没有公司上下文");
      }
      await syncService.resolveConflict(companyId, conflictId, resolution);
      await Promise.all([refreshSummary(), refreshConflicts()]);
    },
    [companyId, refreshConflicts, refreshSummary]
  );

  const syncNow = useCallback(
    async (_trigger: SyncTrigger = "manual"): Promise<SyncRunResult | null> => {
      if (!auth.token || !companyId || !canSync) {
        await refreshSummary();
        return null;
      }

      if (isRunningRef.current) {
        rerunRequestedRef.current = true;
        return null;
      }

      let latestResult: SyncRunResult | null = null;
      isRunningRef.current = true;
      setState("syncing");
      setErrorMessage(null);

      try {
        do {
          rerunRequestedRef.current = false;
          latestResult = await syncService.runSync({
            token: auth.token,
            companyId
          });
          setLastRunResult(latestResult);
          await Promise.all([refreshSummary(), refreshConflicts()]);
        } while (rerunRequestedRef.current);

        setState("idle");
        return latestResult;
      } catch (error) {
        await Promise.all([refreshSummary(), refreshConflicts()]);

        if (isSessionInvalidationError(error)) {
          await auth.invalidateSession();
          setLastRunResult(null);
          setState("idle");
          setErrorMessage(null);
          return null;
        }

        setState("error");
        setErrorMessage(error instanceof Error ? error.message : "同步失败");
        return null;
      } finally {
        isRunningRef.current = false;
      }
    },
    [auth, canSync, companyId, refreshConflicts, refreshSummary]
  );

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

  useEffect(() => {
    void refreshConflicts();
  }, [refreshConflicts]);

  useEffect(() => {
    if (canSync) {
      void syncNow("login");
    }
  }, [canSync, syncNow]);

  useEffect(
    () =>
      subscribeToLocalMutations(() => {
        void syncNow("local_mutation");
      }),
    [syncNow]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void syncNow("foreground");
      }
    });

    return () => {
      subscription.remove();
    };
  }, [syncNow]);

  const value = useMemo<SyncContextValue>(
    () => ({
      state,
      summary,
      conflicts,
      lastRunResult,
      errorMessage,
      refreshSummary,
      refreshConflicts,
      resolveConflict,
      syncNow
    }),
    [
      conflicts,
      errorMessage,
      lastRunResult,
      refreshConflicts,
      refreshSummary,
      resolveConflict,
      state,
      summary,
      syncNow
    ]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSyncStatus(): SyncContextValue {
  const value = useContext(SyncContext);

  if (!value) {
    throw new Error("useSyncStatus must be used inside SyncProvider");
  }

  return value;
}
