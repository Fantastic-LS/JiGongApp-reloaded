---
name: worklog-sync-offline
description: Use this skill when implementing or modifying local-first storage, SQLite persistence, cloud synchronization, sync queue, conflict handling, manual sync, foreground sync, login sync, backup restore sync implications, or sync status UI.
---

# Worklog Offline and Sync Skill

## When to Use

Use this skill for:
- local SQLite data
- sync queue
- local-first mutations
- cloud synchronization
- manual sync
- login sync
- app foreground sync
- sync error handling
- conflict handling
- sync status display
- backup restore implications

## Required Reading

Read:
- `AGENTS.md`
- `docs/sync-strategy.md`
- `docs/data-model.md`
- local database files
- sync feature files
- API sync module
- relevant domain feature files

## Product Rule

The app is local-first:
- save to local first
- allow field work without network
- sync in background when possible
- allow manual sync
- trigger sync after login
- trigger sync after local data changes
- trigger sync when app returns foreground
- trigger sync after manual sync action

## Sync Statuses

Use stable statuses:
- `LOCAL_ONLY`
- `PENDING`
- `SYNCED`
- `FAILED`
- `CONFLICT`

## Mutation Rules

Every local mutation should:
1. write local data
2. create sync operation
3. update UI immediately
4. attempt background sync when possible
5. show failed state if sync fails

## API Sync Rules

Use:
- client mutation id
- server version or updated timestamp
- soft delete propagation
- idempotent mutation handling
- conflict detection

## Conflict Rules

Do not silently overwrite data.

When conflict occurs:
- mark local record as conflict
- show conflict state if user action is required
- prefer explicit resolution for business records
- document strategy in `docs/sync-strategy.md`

## Backup Restore Rules

Backup restore can affect sync:
- restored local data must not accidentally erase cloud data
- restore should require confirmation
- restore should document whether it creates new sync operations or enters local-only mode
- after restore, sync behavior must be explicit

## Done When

- offline creation/edit works
- sync queue works
- manual sync works
- failed sync is visible
- conflict behavior is defined
- docs and acceptance tests are updated