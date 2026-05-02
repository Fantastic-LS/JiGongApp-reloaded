# Workers Module

API worker management module.

- Controller parses auth, params, and shared validation schemas only.
- Service owns role scoping and business rules.
- Repository currently uses an in-memory implementation for endpoint behavior and tests.

Implemented endpoints:

- `GET /api/workers/list?companyId=...`
- `POST /api/workers`
- `GET /api/workers/:workerId`
- `PATCH /api/workers/:workerId`
- `DELETE /api/workers/:workerId`

Worker detail returns role-scoped worker information, cumulative work stats,
inclusive selected-range stats, and historical work logs. Current stats include
total work days, record count, half-day count, overtime count, records with
remarks, average work days per record, and latest work date.
