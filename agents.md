# AGENTS.md

## Project Overview

This repository is a mobile-first work-log management platform for construction crews, small labor teams, bosses, and team leaders.

The product supports:
- phone number login
- SMS verification login
- password login
- registration with password
- password reset by verification code
- forced re-login after password change
- single-company collaboration
- company member invitation by phone number
- role-based permissions
- worker management
- worker ownership by team leader
- single-worker work logging
- batch work logging
- historical work补录
- work log editing and deletion
- dashboard summary
- worker detail statistics
- monthly summary
- Excel export
- full backup and restore
- offline local storage
- local-first cloud synchronization

The app is not a simple note-taking app. It is a real business system for field work logging, boss-level summary, team leader collaboration, and mobile cloud synchronization.

## Product Boundary

Currently supported:
- single company collaboration
- three roles: main boss, deputy boss, team leader
- worker ownership by team leader
- local-first data model
- cloud sync
- phone verification login
- password login
- batch work logging
- Excel export
- full backup and restore

Not currently supported unless explicitly requested:
- multi-company switching
- project dimension management
- automatic wage settlement rule engine
- complete web admin system
- payment or membership system
- complex approval workflow

Do not introduce unsupported features without explicit request.

## Recommended Architecture

Use a monorepo:

- `apps/mobile`: Expo React Native app
- `apps/api`: backend API service
- `packages/shared`: shared types, validation schemas, permission rules, date helpers, workday calculation helpers
- `packages/config`: shared TypeScript, lint, and tooling config
- `docs`: product, architecture, data model, permission, sync, and acceptance documentation

## Tech Stack

Mobile:
- Expo
- React Native
- TypeScript
- Expo Router
- SQLite
- Drizzle ORM
- React Native Paper or another agreed UI library

Backend:
- Node.js
- TypeScript
- NestJS or Fastify
- PostgreSQL
- JWT/session token management
- SMS provider adapter abstraction

Shared:
- Zod for validation
- shared domain types in `packages/shared`
- shared permission logic in `packages/shared`

## Core Domain Terms

Use these domain names consistently:

- User: an account that can log in
- Company: one collaboration organization
- CompanyMember: a user inside a company
- Role:
  - `MAIN_BOSS`
  - `DEPUTY_BOSS`
  - `TEAM_LEADER`
- Worker: labor worker being managed
- WorkerAssignment: ownership relationship between worker and team leader
- WorkLog: one work record for one worker on one date
- WorkUnit:
  - `HALF_DAY`
  - `FULL_DAY`
  - `OVERTIME_HALF_DAY`
- SyncOperation: a local mutation waiting for cloud synchronization
- Backup: full local data export/import package

## Permission Rules

### MAIN_BOSS

Can:
- create company
- invite deputy boss or team leader
- view all workers
- create workers
- edit all workers
- delete workers
- assign workers to team leaders
- view all work logs
- edit all work logs
- delete work logs
- export all data
- perform full backup and restore
- manage member roles
- remove members

### DEPUTY_BOSS

Can:
- view all workers
- create workers
- edit workers
- view all work logs
- create work logs
- edit work logs
- delete work logs when allowed by business rule
- participate in cloud collaboration
- export business data if explicitly allowed by permission config

Cannot:
- invite members
- modify member roles
- remove members
- perform owner-level company administration

### TEAM_LEADER

Can:
- view only assigned workers
- create workers under own ownership
- edit own assigned workers
- create work logs for own assigned workers
- edit work logs for own assigned workers

Cannot:
- view other team leaders' workers
- delete workers
- change worker ownership
- export all data
- perform full database backup and restore
- invite members
- modify company members

## Work Logging Rules

A work log contains:
- worker id
- company id
- date
- work unit
- remark
- creator id
- updater id
- sync status
- created at
- updated at
- deleted at when soft delete is used

Supported work units:
- half day
- full day
- overtime half day

Use stable enum values:
- `HALF_DAY`
- `FULL_DAY`
- `OVERTIME_HALF_DAY`

Recommended numeric values:
- `HALF_DAY` = 0.5
- `FULL_DAY` = 1
- `OVERTIME_HALF_DAY` = 0.5 with overtime flag, or separate work unit display logic

Do not introduce hourly wages, project billing, or automatic wage settlement unless explicitly requested.

## Data Safety Rules

- Prefer soft delete for cloud-synced business entities.
- Do not hard delete synced records unless explicitly requested.
- Never restore backup blindly without warning the user.
- Backup restore must include preview, confirmation, and rollback or safety note.
- Sync must not overwrite newer local data without conflict handling.
- Passwords must never be stored in plaintext.
- SMS verification codes must never be logged.
- Tokens must be stored securely.

## Offline and Sync Rules

The app is local-first:
- save to local database first
- enqueue sync operation
- sync in background when network is available
- allow manual sync
- trigger sync after login, local mutation, app foreground, and manual sync action

Required sync states:
- local only
- pending sync
- synced
- failed
- conflict

Every mutation should be idempotent when possible.

## Directory Rules

Root:
- `docs` contains all product and technical documentation.
- `packages/shared` contains shared types, schemas, permissions, and pure business logic.
- `apps/mobile` contains only mobile app code.
- `apps/api` contains only backend API code.

Mobile:
- route files live in `apps/mobile/src/app`
- feature code lives in `apps/mobile/src/features`
- local database code lives in `apps/mobile/src/db`
- shared UI lives in `apps/mobile/src/shared/ui`
- no direct API calls inside screen files
- no direct database queries inside screen files

API:
- each business domain should be a module:
  - auth
  - users
  - companies
  - invitations
  - members
  - workers
  - work-logs
  - statistics
  - exports
  - backups
  - sync
- controllers should be thin
- business logic belongs in services
- database access belongs in repositories or ORM layer
- permission checks must be centralized

Shared:
- all shared enums and validation schemas must live in `packages/shared`
- do not duplicate role strings or work unit strings across apps

## Testing and Validation

Before finishing any implementation task, run relevant checks when available:

- type check
- lint
- unit tests
- API tests
- mobile tests
- database migration generation
- manual verification notes for mobile UI

If a command does not exist, either add the script or state that it is missing.

## Documentation Rules

When changing business behavior, update at least one relevant file:

- `docs/product-requirements.md`
- `docs/data-model.md`
- `docs/permission-matrix.md`
- `docs/sync-strategy.md`
- `docs/ux-flows.md`
- `docs/acceptance-tests.md`

## Codex Working Rules

## Language Rules

- 后续与用户沟通、计划、总结、验证说明默认使用中文回答。
- 代码、命令、路径、枚举值、错误信息可保留原文；必要时附中文解释。
- 除非用户明确要求英文，或目标文件/外部接口本身要求英文，不主动切换到英文。

Before coding:
- inspect existing files
- read relevant docs
- identify the feature domain
- plan complex work before implementation

During coding:
- make small, reviewable changes
- keep domain logic out of UI
- avoid unnecessary dependencies
- do not change the product boundary silently

After coding:
- summarize changed files
- explain behavior added
- list validation commands run
- list manual test steps
- identify risks or follow-up work

## Definition of Done

A task is done only when:
- implementation matches the requested feature
- permission rules are respected
- local-first behavior is preserved where relevant
- docs are updated when behavior changes
- checks have been run or missing checks are clearly reported
- no unsupported product scope was added
