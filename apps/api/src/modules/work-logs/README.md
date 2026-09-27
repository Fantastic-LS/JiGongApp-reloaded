# Work Logs Module

API module for role-scoped work logging, batch entry, correction reasons, and immutable audit events.

- `POST /api/work-logs` creates one work log for one worker and one business date.
- `POST /api/work-logs/batch` processes a worker/date cross-product (up to 500 entries) and returns per-entry created, skipped, or failed results. A reason is required; duplicate worker/date pairs are skipped.
- `GET /api/work-logs/list?companyId=...` lists role-scoped work logs.
- `GET /api/work-logs/audit?companyId=...` lists role-scoped audit events; an optional `workerId` narrows the list.
- `PATCH /api/work-logs/:workLogId` edits date, work unit, or remark.
- `DELETE /api/work-logs/:workLogId` soft deletes a work log and requires a reason in the request body.

Historical creates (business date before the current Asia/Shanghai date), all edits, and all deletes require a non-empty reason of at least five characters. The same database transaction writes each business mutation and its immutable audit event. Batch entries share a `batchId` for review; a failed entry does not roll back successful entries.

Duplicate rule:

- One active work log is allowed per `workerId + workDate`.
- Create or update that would produce a duplicate returns `409 WORK_LOG_DUPLICATE`.
