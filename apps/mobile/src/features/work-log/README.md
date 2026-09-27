# Work Log Feature

Mobile work-log entry and audit feature.

- `localWorkLogRepository.ts` owns SQLite reads and writes plus `work_logs` sync operation enqueueing.
- `workLogService.ts` owns permission checks, worker scope checks, business-date validation, and duplicate handling.
- `screens/SingleWorkLogScreen.tsx` owns single-worker UI state and reason collection for historical entry, correction, and deletion.
- `screens/BatchWorkLogPanel.tsx` previews and processes one-to-many worker/date combinations with per-entry outcomes.
- `screens/WorkLogAuditScreen.tsx` lists role-scoped audit events from local SQLite for offline review.

Current scope:

- single-worker and multi-worker/date batch logging (up to 500 entries)
- historical entry by choosing a past `YYYY-MM-DD` date, with a required correction reason
- edit and soft delete with a required reason
- immutable create/update/delete audit events committed with the local mutation and sync queue
- role-scoped offline audit history and sync pull of cloud audit events
- explicit duplicate handling for `workerId + workDate`

Duplicate rule:

- Do not create a second active record for the same worker and business date.
- If a duplicate is found, switch the UI to edit the existing record.
