# Execution Plan Template

Use this template for complex features, refactors, sync changes, permission changes, database schema changes, or security-related work.

## Task

Describe the requested change in one or two sentences.

## Current Understanding

Summarize:
- relevant feature domain
- affected roles
- affected data entities
- mobile impact
- API impact
- sync impact
- export or backup impact if any

## Files to Inspect

List the files and folders to read before implementation.

## Product Rules to Preserve

List rules that must not be broken:
- role permissions
- local-first behavior
- sync safety
- data backup safety
- account security
- worker ownership visibility

## Implementation Steps

1. Update shared types or schemas.
2. Update data model or migration if needed.
3. Update API services and permission checks if needed.
4. Update mobile repositories/hooks/components/screens.
5. Update sync behavior if mutation affects synced data.
6. Update tests.
7. Update documentation.

## Validation Plan

Commands to run:
- typecheck
- lint
- tests
- migration generation if needed

Manual checks:
- MAIN_BOSS flow
- DEPUTY_BOSS flow
- TEAM_LEADER flow
- offline flow
- sync flow
- destructive action flow

## Risks

List possible regressions or edge cases.

## Done When

Define concrete acceptance conditions.