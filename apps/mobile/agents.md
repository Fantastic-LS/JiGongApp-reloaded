# apps/mobile/AGENTS.md

## Mobile App Scope

This folder contains the Expo React Native mobile app.

The app must support:
- offline local use
- phone login UI
- password login UI
- registration UI
- forgot password UI
- company invitation acceptance
- role-aware navigation
- worker management
- single and batch work logging
- dashboard
- worker detail statistics
- monthly summary
- Excel export
- full backup and restore UI
- sync status UI

## Mobile Architecture

Use:
- Expo
- React Native
- TypeScript
- Expo Router
- SQLite
- Drizzle ORM
- shared schemas from `packages/shared`

Recommended structure:

```txt
apps/mobile/src/
├─ app/
│  ├─ _layout.tsx
│  ├─ index.tsx
│  ├─ auth/
│  ├─ invitations/
│  ├─ company/
│  ├─ workers/
│  ├─ work-logs/
│  ├─ summary/
│  ├─ exports/
│  ├─ backup/
│  └─ settings/
├─ features/
│  ├─ auth/
│  ├─ company/
│  ├─ invitation/
│  ├─ permission/
│  ├─ worker/
│  ├─ work-log/
│  ├─ dashboard/
│  ├─ statistics/
│  ├─ export/
│  ├─ backup/
│  └─ sync/
├─ db/
├─ api/
├─ shared/
│  ├─ ui/
│  ├─ hooks/
│  ├─ utils/
│  └─ constants/
└─ lib/