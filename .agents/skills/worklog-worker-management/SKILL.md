---
name: worklog-worker-management
description: Use this skill when implementing or modifying worker creation, editing, deletion, search, detail page, worker ownership, boss/team-leader filtering, or worker-related statistics.
---

# Worklog Worker Management Skill

## When to Use

Use this skill for:
- worker list
- worker search
- worker create/edit/delete
- worker detail
- worker ownership assignment
- boss filtering by team leader
- unassigned worker view
- team leader worker scope
- worker statistics

## Required Reading

Read:
- `AGENTS.md`
- `docs/product-requirements.md`
- `docs/data-model.md`
- `docs/permission-matrix.md`
- worker feature files
- work-log feature files
- statistics files

## Worker Fields

Worker information includes:
- name
- phone number
- company id
- owner team leader id or null
- remark
- created by
- updated by
- created at
- updated at
- deleted at when soft delete is used

## List Requirements

Worker list supports:
- search by name
- search by phone number
- boss filter by team leader
- boss filter unassigned workers
- team leader sees only own workers

## Detail Requirements

Worker detail displays:
- basic information
- total work days
- total record count
- latest work date
- selected date range statistics
- historical work records
- remarks

Worker detail actions:
- continue logging work for this worker
- edit worker
- export this worker's data
- delete worker only when allowed

## Permission Rules

- MAIN_BOSS can manage all workers.
- DEPUTY_BOSS can view and do most worker operations unless explicitly restricted.
- TEAM_LEADER can only view/create/edit own assigned workers.
- TEAM_LEADER cannot delete workers.
- TEAM_LEADER cannot change worker ownership.

## Data Safety

- Prefer soft delete for synced worker records.
- Do not delete historical work logs automatically unless explicitly requested.
- If deleting a worker with work logs, show confirmation and explain impact.

## Done When

- worker list works with search/filter
- worker detail shows required stats
- role filters are respected
- destructive actions require confirmation
- docs and acceptance tests are updated