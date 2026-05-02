# API Database

API 云端数据库目录。

当前已包含初始 Drizzle PostgreSQL schema：

- `users`
- `sms_verification_codes`
- `auth_sessions`
- `auth_login_failures`
- `companies`
- `company_members`
- `invitations`
- `workers`
- `work_logs`
- `sync_operations`
- `sync_conflicts`
- `backup_metadata`

本目录当前包含：

- `schema.ts`：云端 Drizzle PostgreSQL schema。
- `client.ts`：基于 `postgres` 与 `drizzle-orm/postgres-js` 的 PostgreSQL client 工厂。

注意：当前 auth repository 支持通过 `AUTH_REPOSITORY_MODE=postgres` 切换到 PostgreSQL；company/member/invitation repository 支持通过 `COMPANY_REPOSITORY_MODE=postgres` 切换到 PostgreSQL。worker、work-log、sync、export、backup repository 仍是内存或占位实现，发布前必须继续迁移并补真实数据库集成测试。
