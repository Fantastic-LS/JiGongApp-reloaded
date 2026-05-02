# Work Log Feature

Mobile work-log entry feature.

- `localWorkLogRepository.ts` owns SQLite reads and writes plus `work_logs` sync operation enqueueing.
- `workLogService.ts` owns permission checks, worker scope checks, business-date validation, and duplicate handling.
- `screens/SingleWorkLogScreen.tsx` owns single-worker UI state only.

Current scope:

- single-worker work logging
- historical entry by choosing a past `YYYY-MM-DD` date
- edit existing work log
- soft delete existing work log with confirmation
- explicit duplicate handling for `workerId + workDate`

Duplicate rule:

- Do not create a second active record for the same worker and business date.
- If a duplicate is found, switch the UI to edit the existing record.
