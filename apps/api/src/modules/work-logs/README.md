# Work Logs Module

API module for single-worker work logging.

- `POST /api/work-logs` creates one work log for one worker and one business date.
- `GET /api/work-logs/list?companyId=...` lists role-scoped work logs.
- `PATCH /api/work-logs/:workLogId` edits date, work unit, or remark.
- `DELETE /api/work-logs/:workLogId` soft deletes a work log.

Duplicate rule:

- One active work log is allowed per `workerId + workDate`.
- Create or update that would produce a duplicate returns `409 WORK_LOG_DUPLICATE`.
