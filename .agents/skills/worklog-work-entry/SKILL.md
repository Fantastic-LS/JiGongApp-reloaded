---
name: worklog-work-entry
description: Use this skill when implementing or modifying single-worker work logging, batch work logging, historical补工, editing work records, deleting work records, work unit values, remarks, or work-log permissions.
---

# Worklog Work Entry Skill

## When to Use

Use this skill for:
- single worker work logging
- batch work logging
- historical补工
- editing work logs
- deleting work logs
- work unit selection
- remarks
- work log list
- work log permission checks

## Required Reading

Read:
- `AGENTS.md`
- `docs/product-requirements.md`
- `docs/data-model.md`
- `docs/permission-matrix.md`
- work-log feature files
- worker feature files
- sync feature files

## Work Log Fields

A work log includes:
- company id
- worker id
- date
- work unit
- remark
- created by
- updated by
- sync status
- created at
- updated at
- deleted at when soft delete is used

## Supported Work Units

- `HALF_DAY`
- `FULL_DAY`
- `OVERTIME_HALF_DAY`

Display labels:
- 半天
- 一天
- 加班半天

## Single Work Logging

Must support:
- selecting one worker
- selecting date
- selecting work unit
- entering remark
- saving offline first
- enqueueing sync operation
- showing success feedback

## Batch Work Logging

Must support:
- searching workers
- selecting multiple workers
- selecting all visible workers
- selecting date
- selecting common work unit
- entering common remark
- saving records for selected workers
- clear confirmation for large batch
- handling duplicates for same worker/date according to business rule

## Historical补工

Must allow:
- selecting historical date
- adding missing work log
- editing existing historical records if permission allows

## Duplicate Rule

If a worker already has a work log on the selected date:
- do not silently create duplicate records
- show update/skip/confirm behavior
- document the selected rule in `docs/product-requirements.md`

## Permission Rules

- MAIN_BOSS can view and edit all work logs.
- DEPUTY_BOSS can view and operate most work logs.
- TEAM_LEADER can only create/edit work logs for own assigned workers.
- TEAM_LEADER cannot affect other team leaders' workers.

## Done When

- single work logging works
- batch work logging works
- duplicate handling is clear
- offline-first saving is preserved
- sync queue is updated
- docs and acceptance tests are updated