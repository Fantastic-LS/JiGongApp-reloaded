---
name: worklog-auth-account
description: Use this skill when implementing or modifying phone login, SMS verification, password login, registration, password reset, password change, forced re-login, token storage, or account session behavior.
---

# Worklog Auth and Account Skill

## When to Use

Use this skill for:
- phone number + verification code login
- phone number + password login
- registration with password
- forgot password
- password reset by verification code
- change password after login
- force re-login after password change
- multi-device login session invalidation
- token storage
- account UI

## Required Reading

Read:
- `AGENTS.md`
- `docs/product-requirements.md`
- `docs/permission-matrix.md`
- mobile auth feature files
- API auth module files
- shared auth schemas

## Product Requirements

The account system must support:
- SMS verification login
- password login
- registration and password setup
- forgot password reset by SMS verification
- logged-in password change
- force old sessions invalid after password change
- multi-device login before password change

## Security Rules

- Never store plaintext passwords.
- Never log passwords.
- Never log SMS verification codes.
- Store tokens securely on mobile.
- Verification codes must expire.
- Verification code requests must be rate-limited.
- Password change must invalidate old sessions.
- Request validation must use shared schemas.
- Error messages should be clear but should not expose sensitive account existence details unnecessarily.

## Mobile UX Rules

Auth screens must include:
- phone number input
- verification code input when needed
- password input with show/hide toggle
- registration flow
- forgot password flow
- change password flow
- loading state
- validation errors
- clear success/failure feedback

## API Rules

API must include:
- send verification code
- login by code
- login by password
- register
- reset password
- change password
- refresh or validate session when applicable
- logout
- invalidate sessions after password change

## Done When

- shared validation schemas are updated
- mobile UI works for required flows
- API endpoints enforce security rules
- tokens are handled safely
- password change invalidates old sessions
- docs and acceptance tests are updated