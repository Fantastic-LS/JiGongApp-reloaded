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
- `work_log_audit_events`
- `sync_operations`
- `sync_conflicts`
- `backup_metadata`

数据库迁移：

- 使用 corepack pnpm db:migrate 按文件名顺序运行 src/db/migrations/*.sql。
- 迁移记录保存在 worklog_schema_migrations；每个文件在事务中执行一次。
- 先对隔离的本地 PostgreSQL 数据库运行并检查结果，再考虑任何部署环境。
- 当前迁移不会自动连接数据库或在 API 启动时修改 schema。
- 0002 会在发现同一 worker/date 有多条未删除记录时失败并要求人工处理；不会删除或覆盖记录。

本目录当前包含：

- `schema.ts`：云端 Drizzle PostgreSQL schema。
- `client.ts`：基于 `postgres` 与 `drizzle-orm/postgres-js` 的 PostgreSQL client 工厂。
- `migrate.ts` 与 `migrations/`：可重复执行且有版本记录的 PostgreSQL migration runner 与 SQL。

注意：当前 auth repository 支持通过 `AUTH_REPOSITORY_MODE=postgres` 切换到 PostgreSQL；company/member/invitation repository 支持通过 `COMPANY_REPOSITORY_MODE=postgres` 切换到 PostgreSQL；worker、work-log 和 sync 幂等审计 repository 支持通过 `BUSINESS_REPOSITORY_MODE=postgres` 切换到 PostgreSQL。统计、导出和备份 API 已有服务路径。API 仓储测试已在隔离的 PGlite PostgreSQL 测试库运行；发布前仍需在标准 PostgreSQL 部署环境执行集成验证。
