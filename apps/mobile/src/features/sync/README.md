# Sync Feature

移动端本地优先同步实现。

- `syncEvents.ts`：本地 worker/work-log mutation 入队后的轻量事件总线。
- `syncApi.ts`：调用 API `POST /api/sync/push` 和 `GET /api/sync/pull`。
- `localSyncRepository.ts`：读取本地 `sync_operations`，写入推送结果、拉取结果、`sync_metadata` 和 `sync_conflicts`。
- `syncService.ts`：按“先 push、后 pull”的顺序执行一次同步。
- `SyncContext.tsx`：接入登录后同步、本地变更后同步、前台恢复同步和手动同步。
- `screens/SyncStatusScreen.tsx`：设置页中的同步状态和手动同步入口。

首版冲突策略是保守暴露：标记 `CONFLICT`，写入 `sync_conflicts`，不自动合并或覆盖。
