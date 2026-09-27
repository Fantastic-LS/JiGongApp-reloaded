# 同步策略

本文档定义移动端本地优先和云同步的首版策略。同步实现必须保护离线可用性、权限边界和冲突安全。

## 核心原则

- 移动端先写本地 SQLite，再创建 `SyncOperation`。
- 同一条本地业务 mutation 中，业务表写入与 `sync_operations` 入队必须同事务提交。
- API 只接受经过身份认证和权限校验的同步操作。
- 每个同步操作必须带 `clientMutationId`，服务端按该 ID 幂等处理。
- 同步不得静默覆盖较新的本地或服务端数据。
- 云同步业务实体默认软删除，删除事件必须能传播到其他设备。
- 同步失败不能丢失本地数据。

## 已实现的初始数据结构

- 移动端本地 schema：`apps/mobile/src/db/schema.ts`。
- API 云端 schema：`apps/api/src/db/schema.ts`。
- 当前尚未配置 Drizzle Kit 迁移生成流程，因此迁移目录暂为说明文件；后续接入迁移工具后必须从 schema 生成迁移。

## 本地 schema 规则

- 同步业务表保存 `sync_status` 和 `server_version`。
- `sync_operations` 是本地队列，保存 `client_mutation_id`、实体类型、实体 ID、操作类型、payload、基线版本、状态、错误和重试次数。
- `sync_conflicts` 保存本地待用户处理的冲突详情。
- `work_logs.work_date` 使用 `YYYY-MM-DD` 文本，不使用时间戳表达业务日期。
- `workers.owner_member_id` 表示当前组长归属，可为空。
- 删除业务数据时写入 `deleted_at` 并进入同步队列，不直接硬删除历史业务记录。

## 云端 schema 规则

- 云端业务表保存 `server_version`，不保存移动端 `sync_status`。
- `sync_operations.client_mutation_id` 唯一，用于幂等处理重复推送。
- `sync_conflicts` 保存服务端检测到的冲突审计。
- `work_logs.work_date` 使用 PostgreSQL `date`，TypeScript 侧按 `YYYY-MM-DD` 字符串处理。
- 云端保存 `password_hash`、`sms_verification_codes.code_hash`、`auth_sessions.token_hash`，不得保存明文密码、验证码或 token。

## 同步状态

| 状态 | 说明 |
| --- | --- |
| `LOCAL_ONLY` | 仅存在本地，尚未进入同步队列或仅作为本地草稿。 |
| `PENDING` | 已进入同步队列，等待推送。 |
| `SYNCED` | 已与服务端确认一致。 |
| `FAILED` | 推送失败，可重试，需要保存失败原因。 |
| `CONFLICT` | 本地变更与服务端版本冲突，需要显式处理。 |

## 同步触发时机

- 登录成功后。
- 本地新增、编辑、删除业务数据后。
- App 回到前台后。
- 网络恢复后。
- 用户手动点击同步后。

触发同步不代表立即成功，UI 必须展示待同步、失败或冲突状态。

## 推送流程

1. 读取本地 `PENDING` 或可重试 `FAILED` 的 `SyncOperation`。
2. 按创建时间顺序推送。
3. 请求携带 `clientMutationId`、实体类型、实体 ID、操作类型、payload、`baseServerVersion`。
4. API 验证用户、公司、角色、资源归属和 schema。
5. API 按 `clientMutationId` 判断是否重复提交。
6. API 比较 `baseServerVersion` 和当前服务端版本。
7. 无冲突则写入服务端并返回新版本。
8. 有冲突则返回冲突详情，移动端标记 `CONFLICT`。

## 拉取流程

1. 移动端保存每个公司或实体集合的同步游标。
2. API 支持按时间戳或服务端版本增量拉取。
3. 返回新增、更新、软删除记录和最新游标。
4. 移动端合并到本地数据库。
5. 若本地同一实体存在未推送变更，不得直接覆盖，必须进入冲突流程或延迟合并。

## 冲突处理

冲突至少包含：

- 实体类型和实体 ID。
- 本地版本。
- 服务端版本。
- 本地变更摘要。
- 服务端变更摘要。
- 冲突原因。

首版可以先提供保守策略：

- 不自动覆盖。
- 标记 `CONFLICT`。
- 用户在 UI 中查看冲突。
- 允许用户选择保留本地、使用服务端、或重新编辑后提交。

## 权限与同步

- 离线期间角色或工人归属可能变化。
- 同步推送时以服务端当前权限为准。
- 若服务端拒绝操作，移动端应标记 `FAILED` 并显示权限变化原因。
- 组长离线创建非归属工人的记工，即使本地误放行，服务端也必须拒绝。

## 软删除

- `Worker`、`WorkerAssignment`、`WorkLog` 等云同步业务实体优先使用 `deletedAt`。
- 删除操作进入同步队列。
- 拉取时必须传播软删除状态。
- 不允许硬删除已同步业务记录，除非后续明确设计数据清理策略。

## 备份与恢复对同步的影响

- 恢复前必须暂停自动同步或进入恢复流程专用状态。
- 恢复前展示预览：实体数量、时间范围、是否包含待同步操作。
- 恢复后必须重新计算本地同步状态。
- 不得把旧备份直接推送覆盖服务端较新数据。

## 暂不支持

- 多公司同步切换。
- 项目维度同步。
- 工资结算同步。
- 审批流同步。
- 会员或支付状态同步。

## 当前实现：工人本地优先写入

- 移动端工人新增、编辑、删除由 `localWorkerRepository` 先写入本地 SQLite `workers` 表。
- `workers` 表写入与 `sync_operations(entity_type = workers)` 入队在同一事务中提交；如果任一步失败，整次本地 mutation 回滚，不留下“业务表已写、队列未入”的半成功状态。
- 每次本地变更都会追加一条 `sync_operations`，`entity_type = workers`，`operation` 为 `CREATE`、`UPDATE` 或 `DELETE`。
- 工人变更写入后将 `workers.sync_status` 标记为 `PENDING`；列表用该状态展示待同步、失败、冲突或已同步。
- 删除工人只写入 `deleted_at` 并创建 `DELETE` 同步操作，不会删除历史 `work_logs`。
- 当前移动端通过 sync 模块推送和拉取数据，并记录失败、冲突及重试状态；不得把待同步数据静默标记为成功。

## 当前实现：记工本地优先写入

- 移动端单人工记录入由 `localWorkLogRepository` 先写入本地 SQLite `work_logs` 表。
- `work_logs` 表写入与 `sync_operations(entity_type = work_logs)` 入队在同一事务中提交；如果任一步失败，整次本地 mutation 回滚，不留下永远无法同步的本地记录。
- 新增、编辑、删除会追加 `sync_operations`，`entity_type = work_logs`，`operation` 为 `CREATE`、`UPDATE` 或 `DELETE`。
- 本地变更后将 `work_logs.sync_status` 标记为 `PENDING`，UI 展示待同步、失败、冲突或已同步状态。
- 删除记工只写入 `deleted_at` 并创建 `DELETE` 同步操作，不硬删除历史记录。
- 重复规则在本地保存前和 API 写入前都执行：同一 `worker_id + work_date` 只允许一条未删除记录。
- 当前实现由 sync 模块负责推送、重试、冲突记录和显式解决；冲突不得静默覆盖。

## 当前实现：Dashboard 本地只读统计

- 移动端 Dashboard 不直接访问云端 API，也不创建 `sync_operations`。
- Dashboard 从本地 `workers` 与 `work_logs` 读取当前角色可见范围内的数据，因此离线状态下仍可展示最近一次本地数据。
- 本地新增、编辑、删除工人与记工后，Dashboard 在页面获得焦点时重新读取本地库并反映最新状态；云端是否已同步由记录自身 `sync_status` 展示。
- 当后续同步拉取更新本地数据后，Dashboard 只需重新读取本地库，不应绕过本地权限过滤或静默覆盖冲突状态。

## 当前实现：月度汇总本地只读统计

- 移动端月度汇总不直接访问云端 API，也不创建 `sync_operations`。
- 月度汇总从本地 `workers` 与 `work_logs` 读取当前角色可见范围内的数据，因此离线状态下仍可用于月末复核。
- 本地待同步记录会立即计入月度汇总；是否已同步由后续记工列表、详情或同步状态页面展示。
- 后续同步拉取新数据或软删除后，月度汇总重新加载即可反映本地库最新状态；冲突记录不得被静默合并为统计成功。

## 当前实现：导出本地只读

- 移动端导出不直接访问云端 API，也不创建 `sync_operations`。
- 导出使用当前本地库中的可见工人和可见记工，离线时仍可生成 CSV。
- 本地待同步记录会被导出；是否已同步需要结合记录同步状态和后续同步页面判断。
- 冲突数据不应被导出逻辑静默覆盖或改写；导出只读取当前本地状态。

## 当前实现：备份恢复的同步影响

- 备份导出是本地只读读取加一条 `backup_metadata` 审计记录，不会创建业务 `sync_operations`。
- 备份 JSON 会包含当前公司的 `sync_operations` 快照，用于展示待同步数量和审计风险，但恢复时不会把这些旧操作重新放回活跃队列。
- 恢复策略固定为 `LOCAL_REPLACE_NO_CLOUD_PUSH`：只替换本地 SQLite，不调用云端 API，不删除云端数据，不自动推送旧备份覆盖服务器。
- 恢复前 UI 必须展示预览：工人数量、记工数量、同步队列数量、待处理同步数量、冲突数量和业务日期范围。
- 确认恢复后，移动端会清空当前公司活跃 `sync_operations`，避免旧 `clientMutationId` 或旧 payload 被后续同步模块误推送。
- 恢复后的业务记录会重新计算同步状态：`SYNCED` 保留，`CONFLICT` 保留，`PENDING` 和 `FAILED` 改为 `LOCAL_ONLY`。
- `LOCAL_ONLY` 表示恢复后的本地数据需要后续显式同步策略处理；在没有用户确认的云恢复策略前，不得自动把这些记录当作待推送变更。
- 备份所属公司 ID 必须匹配当前公司 ID；不支持通过备份恢复实现多公司切换或跨公司导入。

## 当前实现：本地优先云同步

本阶段已接入首版同步闭环，覆盖 `workers` 和 `work_logs` 两类业务数据。移动端仍然先写本地 SQLite，再创建 `sync_operations`，同步失败不会阻塞现场继续记工。

### API 接口

- `POST /api/sync/push`：接收本地队列中的 mutation，字段包括 `clientMutationId`、`companyId`、`entityType`、`entityId`、`operation`、`payload` 和 `baseServerVersion`。
- `GET /api/sync/pull?companyId=...&since=...`：按公司和可选游标拉取当前成员可见的工人、记工和软删除记录。
- `GET /api/sync`：返回同步模块状态和接口说明。

### 移动端触发

- `SyncProvider` 在登录并加载到公司上下文后自动同步。
- `localWorkerRepository` 和 `localWorkLogRepository` 每次本地 mutation 入队后发出本地变更事件，后台尝试同步。
- App 回到前台时触发同步。
- `settings` 路由展示同步状态，并提供手动同步按钮。

### 本地队列和状态

- `sync_operations` 中 `PENDING` 和 `FAILED` 会按创建时间顺序推送，单次最多推送 25 条。
- 推送成功或服务端判定为重复提交时，本地操作标记为 `SYNCED`，业务记录写入服务端返回的 `serverVersion`。
- 推送失败时，本地操作标记为 `FAILED`，记录 `error_message`、`attempt_count` 和 `last_attempt_at`。
- `sync_metadata` 记录每个公司的 `last_pull_cursor` 和 `last_successful_sync_at`。
- 设置页显示最近成功同步时间、待同步数、失败数和冲突数。

### 冲突策略

- API 会比较 `baseServerVersion` 和服务端当前 `serverVersion`；不一致时返回 `CONFLICT` 和服务端记录快照。
- 移动端收到 `CONFLICT` 后，将对应业务记录标记为 `CONFLICT`，并写入 `sync_conflicts`，不自动覆盖本地或云端。
- 拉取时，如果本地同一实体仍有 `PENDING`、`FAILED` 或 `CONFLICT` 队列项，拉取结果不会直接覆盖本地记录，而是写入冲突。
- 当前移动端同步状态页展示未解决冲突、本地与云端内容、版本号及原因；用户可显式选择保留本地并重试，或采用云端版本。系统不自动合并或覆盖。
- 记工审计事件随角色可见的记工数据从 API 拉取并写入本地 SQLite，供审计页离线查看。

### 权限边界

- API 推送和拉取都以服务端当前公司成员身份为准。
- `TEAM_LEADER` 拉取只返回自己归属范围内的工人和记工。
- `TEAM_LEADER` 即使本地构造了越权 worker 或 work log mutation，API 也会返回 `FAILED/PERMISSION_DENIED`。
- 移动端 UI 隐藏不是权限边界；服务端同步接口仍执行共享权限 helper 对应的角色和归属检查。

### 备份恢复影响

- 备份恢复策略保持 `LOCAL_REPLACE_NO_CLOUD_PUSH`。
- 恢复会清空当前公司的活跃 `sync_operations`，避免旧 `clientMutationId` 或旧 payload 被后续同步误推送。
- 恢复后的 `PENDING` 和 `FAILED` 业务记录转为 `LOCAL_ONLY`，不会被当前同步服务自动当作待推送记录。
- 如需把恢复数据写入云端，后续必须设计显式云恢复策略，不能由普通后台同步隐式覆盖。

## 当前实现补充：记工审计同步

- work_logs 的 CREATE、UPDATE、DELETE mutation 在 payload 中携带稳定 auditEvent.id、batchId 和 reason；worker/company/operator/时间及前后值由服务端当前身份和持久化记录生成。
- 移动端本地写入 work_logs、work_log_audit_events 与 sync_operations 使用同一 SQLite transaction；任一步失败都回滚该条记录。
- 服务端 work_logs 与 work_log_audit_events 使用同一 PostgreSQL transaction；sync_operations 幂等处理另按 clientMutationId 记录结果。
- POST /api/work-logs/batch 接受 workerIds 与 workDates 的交叉组合。每条记录独立提交，响应列出 created、skipped、failed；跳过和失败包含工人、日期及原因。
- 历史日期、批量、多日、修改和删除都在业务层校验至少 5 个有效字符的补记原因；API 也会独立校验，普通 remark 不作补记原因。
- 拉取响应包括 workLogAuditEvents，并按当前成员可见工人过滤。相同审计事件 ID 在本地只插入一次。
- 同步状态页列出本地冲突，用户可明确选择保留本地后以最新 serverVersion 重试，或采用云端数据；采用云端会将关联待同步操作关闭为已处理。

## 当前 PostgreSQL migrations

- apps/api/src/db/migrate.ts 通过 worklog_schema_migrations 记录已执行文件，按文件名依次执行事务。
- 0001_initial_schema.sql 提供表与枚举基线；0002_work_log_audit.sql 增加审计事件表和活动 worker/date 唯一索引。
- 0002 检查既有重复记录；发现后失败并停止，不删除或覆盖业务数据。
- 本轮在隔离的 PGlite PostgreSQL 测试库运行迁移和 API repository 测试，没有使用生产 DATABASE_URL。
