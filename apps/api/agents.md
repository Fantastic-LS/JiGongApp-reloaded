# apps/api/AGENTS.md

## API Scope

This folder contains the backend API for account, company collaboration, permissions, cloud sync, export, and backup.

The API must support:
- phone number account
- SMS verification code flow
- password login
- registration with password
- forgot password reset
- password change
- forced re-login after password change
- company creation
- invitation by phone number
- invitation acceptance
- member role management
- worker management
- worker ownership
- work logs
- dashboard and statistics queries
- export generation
- cloud sync endpoints

## API Architecture

Use modules:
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

Controllers:
- validate request
- call service
- return response

Services:
- implement business rules
- enforce permissions
- call repositories

Repositories:
- database access only

## Security Rules

- Never store plaintext passwords.
- Hash passwords with a secure password hashing algorithm.
- SMS verification codes must be hashed or stored safely.
- SMS verification codes must expire.
- Rate limit SMS code requests.
- Rate limit login attempts.
- Force old sessions invalid after password change.
- Do not return sensitive token data in logs.
- Validate all request bodies with shared schemas.

## Permission Rules

Always check:
- current user id
- current company id
- current role
- target resource company id
- target worker ownership when role is TEAM_LEADER

Never rely only on frontend permission checks.

## Sync API Rules

Sync endpoints must:
- accept client mutation id for idempotency
- support incremental pull by timestamp or version
- return server authoritative version
- identify conflicts
- avoid overwriting newer records accidentally
- preserve soft-deleted records for sync propagation

## API Validation

Before finishing:
- run typecheck
- run lint
- run unit tests
- run API tests when available
- update API docs or acceptance tests when behavior changes