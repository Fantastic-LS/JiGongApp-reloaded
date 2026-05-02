# Mobile Database

移动端本地数据库目录。

当前已包含初始 Drizzle SQLite schema：

- `users`
- `auth_sessions`
- `companies`
- `company_members`
- `invitations`
- `workers`
- `work_logs`
- `sync_operations`
- `sync_conflicts`
- `sync_metadata`
- `backup_metadata`

本目录只定义数据模型和同步队列表结构，不包含 repository、业务 service 或同步执行逻辑。
