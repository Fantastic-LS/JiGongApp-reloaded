---
name: worklog-qa-review
description: Use this skill before release, before merging a large feature, or when reviewing account, permissions, worker scope, work logging, sync, export, backup, UX states, and regression risks in the work-log platform.
---

# Worklog QA Review Skill

## When to Use

Use this skill for:
- release review
- large feature review
- permission review
- sync review
- account security review
- data safety review
- export and backup review
- regression review

## Review Dimensions

### 1. Account Security

Check:
- password is never plaintext
- SMS code is not logged
- verification code expires
- password change invalidates old sessions
- password input has show/hide toggle
- login state refreshes correctly

### 2. Role Permissions

Check:
- MAIN_BOSS can perform owner-level actions
- DEPUTY_BOSS cannot invite, change roles, or remove members
- TEAM_LEADER only sees assigned workers
- TEAM_LEADER cannot delete workers
- TEAM_LEADER cannot change ownership
- export and backup permissions are enforced
- API does not rely only on UI hiding

### 3. Worker Management

Check:
- worker create/edit/delete works
- search by name works
- search by phone works
- boss can filter by team leader
- boss can view unassigned workers
- worker detail statistics are correct

### 4. Work Logging

Check:
- single work logging works
- batch work logging works
- historical补工 works
- edit work log works
- delete work log works
- duplicate worker/date behavior is clear
- remarks are saved and counted

### 5. Statistics

Check:
- dashboard counts are correct
- worker statistics are correct
- monthly summary is correct
- date ranges are inclusive and consistent

### 6. Export and Backup

Check:
- single worker export works
- all worker export works
- date range export works
- backup export works
- backup restore requires confirmation
- backup restore risk is explained

### 7. Offline and Sync

Check:
- local save works without network
- sync queue is created
- manual sync works
- foreground sync works
- login sync works
- failed sync is visible
- conflict state is handled

### 8. UX

Check:
- keyboard does not block inputs
- lists have loading, empty, error states
- destructive actions require confirmation
- UI feedback is timely after create/edit/delete
- account page invitation and member management feedback is timely

## Output Format

Return:
- issue
- severity
- affected role
- affected module
- recommended fix
- files to inspect
- validation steps