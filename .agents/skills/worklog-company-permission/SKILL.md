---
name: worklog-company-permission
description: Use this skill when implementing or modifying company creation, company members, role permissions, invitations, member management, worker ownership, or role-aware UI/API access.
---

# Worklog Company and Permission Skill

## When to Use

Use this skill for:
- company creation
- member invitation by phone number
- accepting invitations
- role management
- member removal
- worker ownership by team leader
- permission matrix changes
- role-aware navigation
- API authorization logic

## Required Reading

Read:
- `AGENTS.md`
- `docs/permission-matrix.md`
- `docs/data-model.md`
- shared permission helpers
- mobile company/invitation/permission features
- API companies/invitations/members/permissions modules

## Roles

Supported roles:
- `MAIN_BOSS`
- `DEPUTY_BOSS`
- `TEAM_LEADER`

## Permission Rules

MAIN_BOSS can:
- create company
- invite deputy boss or team leader
- view all workers
- assign workers to team leaders
- view all work logs
- export all data
- perform full backup and restore
- manage member roles
- remove members

DEPUTY_BOSS can:
- view all workers
- view all work logs
- do most business operations
- participate in cloud collaboration

DEPUTY_BOSS cannot:
- invite members
- modify member roles
- remove members

TEAM_LEADER can:
- view own assigned workers
- create own assigned workers
- log work for own assigned workers
- edit own assigned workers

TEAM_LEADER cannot:
- view other team leaders' workers
- delete workers
- modify worker ownership
- export all data
- perform full backup and restore

## Invitation Rules

- Main boss invites by phone number.
- Invitation target role can be deputy boss or team leader.
- Invited user sees pending invitations after login.
- User joins company after accepting invitation.
- Invitation status must be tracked.
- Expired or cancelled invitations cannot be accepted.

## Implementation Rules

- Centralize permission logic in `packages/shared`.
- API must enforce permissions independently of mobile UI.
- Mobile UI can hide unavailable actions but must not be the only protection.
- Always filter TEAM_LEADER data by worker ownership.
- Add tests for permission helpers.

## Done When

- permission matrix is implemented in shared logic
- mobile navigation/actions respect roles
- API endpoints enforce roles
- invitation flow works
- docs and acceptance tests are updated