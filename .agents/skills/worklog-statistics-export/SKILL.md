---
name: worklog-statistics-export
description: Use this skill when implementing or modifying dashboard summaries, worker statistics, monthly summary, Excel export, date range export, all-worker export, single-worker export, or report-related calculations.
---

# Worklog Statistics and Export Skill

## When to Use

Use this skill for:
- dashboard summary
- worker detail statistics
- monthly summary
- Excel export
- date range export
- all-worker export
- single-worker export
- report calculations

## Required Reading

Read:
- `AGENTS.md`
- `docs/product-requirements.md`
- `docs/data-model.md`
- `docs/permission-matrix.md`
- statistics feature files
- export feature files
- worker and work-log data model

## Dashboard Requirements

Dashboard shows:
- today's logged worker count
- today's total work days
- today's records with remarks count
- recent work log records

## Worker Statistics

Worker detail statistics include:
- total work days
- record count
- half-day record count
- overtime record count
- records with remarks count
- average work day per record
- latest work date
- selected date range summary

## Monthly Summary

Monthly summary supports:
- selected month
- quick month switching
- all visible workers according to role permission
- each worker's total work days
- each worker's record count

## Export Requirements

Excel export supports:
- single worker export
- all workers export
- date range export

Export use cases:
- salary calculation
- finance handoff
- archive
- boss monthly review

## Permission Rules

- MAIN_BOSS can export all data.
- TEAM_LEADER cannot export all data.
- TEAM_LEADER may export own worker data only if explicitly allowed by product rule.
- Exports must respect the same data visibility rules as screens.

## Calculation Rules

- Use shared calculation helpers.
- Do not duplicate calculation formulas across screens.
- Date range filters must be inclusive and documented.
- Business date uses `YYYY-MM-DD`.

## Done When

- statistics match source work logs
- dashboard works
- worker detail statistics work
- monthly summary works
- export respects permissions
- generated Excel structure is documented
- docs and acceptance tests are updated