# packages/shared/AGENTS.md

## Shared Package Scope

This package contains shared domain logic used by mobile and API.

It should include:
- role enums
- work unit enums
- sync status enums
- invitation status enums
- validation schemas
- permission helpers
- date helpers
- workday calculation helpers
- shared DTO types

## Rules

- Keep this package platform-neutral.
- Do not import React Native code.
- Do not import backend framework code.
- Do not access database directly.
- Keep functions pure where possible.
- Use TypeScript types and Zod schemas consistently.

## Required Shared Domain Values

Roles:
- `MAIN_BOSS`
- `DEPUTY_BOSS`
- `TEAM_LEADER`

Work units:
- `HALF_DAY`
- `FULL_DAY`
- `OVERTIME_HALF_DAY`

Invitation statuses:
- `PENDING`
- `ACCEPTED`
- `EXPIRED`
- `CANCELLED`

Sync statuses:
- `LOCAL_ONLY`
- `PENDING`
- `SYNCED`
- `FAILED`
- `CONFLICT`

## Validation

Before finishing:
- run typecheck
- run unit tests for permission and calculation helpers