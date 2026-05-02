# Worker Feature

Mobile worker management feature.

- `localWorkerRepository.ts` owns SQLite reads and writes plus worker sync operation enqueueing.
- `workerService.ts` owns role scoping and permission checks by reusing `packages/shared`.
- `screens/WorkerManagementScreen.tsx` owns UI state only; route files stay thin.

Current scope:

- add, edit, soft delete worker
- search by worker name or phone
- boss filters by team leader or unassigned workers
- team leader sees only owned workers
- worker detail basic information, remarks, cumulative statistics, inclusive date range statistics, and historical work logs backed by local `work_logs`
- worker detail actions for continue logging, edit, allowed export, and allowed delete
