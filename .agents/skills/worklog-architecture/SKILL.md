---
name: worklog-architecture
description: Use this skill when creating or modifying the monorepo architecture, module boundaries, project structure, shared packages, documentation structure, or cross-app conventions for the work-log platform.
---

# Worklog Architecture Skill

## When to Use

Use this skill when the task involves:
- project initialization
- monorepo structure
- mobile/API/shared package boundaries
- docs structure
- global conventions
- refactoring feature locations
- adding a new domain module

## Required Reading

Before working, read:
- `AGENTS.md`
- `docs/product-requirements.md` if it exists
- `docs/architecture.md` if it exists
- `docs/data-model.md` if it exists
- current folder structure

## Architecture Principles

- This is a mobile-first, local-first work-log collaboration app.
- Mobile must work offline.
- API supports account, company, permission, sync, and cloud collaboration.
- Shared package owns enums, validation schemas, permission helpers, and pure domain logic.
- Do not duplicate role strings, sync status strings, or work unit strings.
- Keep screens thin.
- Keep controllers thin.
- Keep business logic in services.
- Keep data access in repositories or database layer.

## Required Structure

Root:
- `apps/mobile`
- `apps/api`
- `packages/shared`
- `packages/config`
- `docs`

Mobile domains:
- auth
- company
- invitation
- permission
- worker
- work-log
- dashboard
- statistics
- export
- backup
- sync

API modules:
- auth
- users
- companies
- invitations
- members
- permissions
- workers
- work-logs
- statistics
- exports
- backups
- sync

## Output Requirements

When finished, summarize:
- created or changed directories
- architecture decisions made
- any deviations from expected structure
- validation performed