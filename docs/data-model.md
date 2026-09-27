# 数据模型

本文档定义首版核心实体和字段方向。字段名用于指导 shared schema、本地 SQLite、服务端 PostgreSQL 和同步协议。

当前已实现初始 schema：

- 移动端 SQLite：`apps/mobile/src/db/schema.ts`
- API PostgreSQL：`apps/api/src/db/schema.ts`

当前仓库尚未配置 Drizzle Kit 迁移生成流程，因此暂未生成 SQL 迁移文件。迁移目录已保留，后续接入迁移工具后应从 schema 生成迁移。

## 本地与云端差异

| 领域 | 移动端 SQLite | API PostgreSQL |
| --- | --- | --- |
| ID | `text` 主键，由客户端或服务端生成，支持离线创建。 | `text` 主键，接受客户端离线生成的稳定 ID。 |
| 时间 | ISO 字符串文本，便于 SQLite 和移动端处理。 | `timestamp with time zone`，由服务端统一保存。 |
| 业务日期 | `work_date` 文本，必须符合 `YYYY-MM-DD`。 | `date` 类型，TypeScript 侧按 `YYYY-MM-DD` 字符串处理。 |
| 同步状态 | 同步业务表保留 `sync_status` 和 `server_version`。 | 业务表保留 `server_version`，不保存移动端本地状态。 |
| 同步队列 | `sync_operations` 是本地待推送队列。 | `sync_operations` 是幂等处理和结果审计表。 |
| 冲突 | `sync_conflicts` 保存需要用户处理的本地冲突。 | `sync_conflicts` 保存服务端检测到的冲突审计。 |
| 账号安全 | 不存密码哈希或短信验证码；`auth_sessions.secure_token_key` 只保存安全存储键名。 | 存 `password_hash`、`sms_verification_codes.code_hash`、`auth_sessions.token_hash` 和 `auth_login_failures`。 |
| 备份 | `backup_metadata` 记录本地备份文件和恢复状态。 | `backup_metadata` 记录云端备份元数据或上传对象键。 |

## 通用字段

云同步业务实体建议包含：

| 字段 | 说明 |
| --- | --- |
| `id` | 全局稳定 ID，建议使用 UUID 或兼容离线创建的 ID。 |
| `companyId` | 所属公司，单公司协作下仍需保留，避免跨公司数据污染。 |
| `createdAt` | 创建时间。 |
| `updatedAt` | 更新时间，用于排序和冲突判断。 |
| `deletedAt` | 软删除时间，未删除为空。 |
| `syncStatus` | 仅移动端本地同步状态：`LOCAL_ONLY`、`PENDING`、`SYNCED`、`FAILED`、`CONFLICT`。 |
| `serverVersion` | 服务端版本或递增修订号，用于增量同步和冲突判断。 |

## 枚举

### `Role`

- `MAIN_BOSS`
- `DEPUTY_BOSS`
- `TEAM_LEADER`

### `WorkUnit`

- `HALF_DAY`：0.5 天。
- `FULL_DAY`：1 天。
- `OVERTIME_HALF_DAY`：加班半天，统计时需要与普通半天区分展示。

### `InvitationStatus`

- `PENDING`
- `ACCEPTED`
- `EXPIRED`
- `CANCELLED`

### `SyncStatus`

- `LOCAL_ONLY`
- `PENDING`
- `SYNCED`
- `FAILED`
- `CONFLICT`

## 实体

### `User`

登录账号。

| 字段 | 说明 |
| --- | --- |
| `id` | 用户 ID。 |
| `phone` | 手机号，唯一登录标识。 |
| `passwordHash` | 密码哈希，仅服务端存储。 |
| `passwordChangedAt` | 密码变更时间，用于强制旧 token 失效。 |
| `createdAt` / `updatedAt` | 时间戳。 |

移动端不得存储 `passwordHash`。

### `SmsVerificationCode`

短信验证码服务端记录。

| 字段 | 说明 |
| --- | --- |
| `id` | 记录 ID。 |
| `phone` | 手机号。 |
| `codeHash` | 验证码哈希。 |
| `purpose` | 登录、注册、找回密码等用途。 |
| `expiresAt` | 过期时间。 |
| `consumedAt` | 使用时间。 |
| `requestIp` | 请求来源，可用于风控。 |

验证码不得明文记录到日志。

### `Session`

登录会话或刷新 token 记录。

| 字段 | 说明 |
| --- | --- |
| `id` | 会话 ID。 |
| `userId` | 用户 ID。 |
| `tokenHash` | token 哈希或服务端会话标识。 |
| `expiresAt` | 过期时间。 |
| `revokedAt` | 撤销时间。 |
| `createdAt` | 创建时间。 |

修改密码后，应撤销旧会话或通过 `passwordChangedAt` 判定旧 token 无效。

移动端 `auth_sessions` 只保存会话元数据和 `secure_token_key`，实际 token 必须保存在安全存储中。

### `AuthLoginFailure`

服务端密码登录失败频控记录。

| 字段 | 说明 |
| --- | --- |
| `phone` | 手机号，主键。 |
| `count` | 当前时间窗口内失败次数。 |
| `firstFailedAt` | 当前时间窗口第一次失败时间。 |
| `updatedAt` | 最近更新时间。 |

PostgreSQL auth repository 使用该表持久化登录失败频控窗口，避免 API 进程重启后立即清空失败计数。API 当前账号仓储可通过 `AUTH_REPOSITORY_MODE=postgres` 切换到 PostgreSQL；默认开发模式仍可使用内存实现便于快速测试。

### `Company`

单个协作组织。

| 字段 | 说明 |
| --- | --- |
| `id` | 公司 ID。 |
| `name` | 公司名称。 |
| `ownerUserId` | 主老板用户 ID。 |
| `createdAt` / `updatedAt` / `deletedAt` | 时间戳。 |

首版不支持多公司切换。

### `CompanyMember`

用户在公司中的成员身份。

| 字段 | 说明 |
| --- | --- |
| `id` | 成员 ID。 |
| `companyId` | 公司 ID。 |
| `userId` | 用户 ID。 |
| `role` | `MAIN_BOSS`、`DEPUTY_BOSS` 或 `TEAM_LEADER`。 |
| `joinedAt` | 加入时间。 |
| `removedAt` | 移除时间。 |

同一用户在首版只参与一个公司上下文。

### `Invitation`

手机号邀请。

| 字段 | 说明 |
| --- | --- |
| `id` | 邀请 ID。 |
| `companyId` | 公司 ID。 |
| `phone` | 被邀请手机号。 |
| `role` | 邀请加入后的角色。 |
| `status` | 邀请状态。 |
| `invitedByUserId` | 邀请人。 |
| `expiresAt` | 过期时间。 |
| `acceptedAt` | 接受时间。 |

只有 `MAIN_BOSS` 可以邀请成员。

API 当前公司协作仓储可通过 `COMPANY_REPOSITORY_MODE=postgres` 切换到 PostgreSQL，覆盖 `companies`、`company_members` 和 `invitations`。服务端返回成员手机号时通过 `company_members.user_id -> users.phone` 关联读取，不在成员表重复保存手机号。默认开发模式仍可使用内存实现。

### `Worker`

被管理的劳务工人。

| 字段 | 说明 |
| --- | --- |
| `id` | 工人 ID。 |
| `companyId` | 公司 ID。 |
| `name` | 工人姓名。 |
| `phone` | 工人手机号，可为空。 |
| `ownerMemberId` | 所属组长成员 ID，可为空。首版用该字段表达工人归属。 |
| `remark` | 备注。 |
| `createdBy` | 创建人用户 ID。 |
| `updatedBy` | 更新人用户 ID。 |
| `createdAt` / `updatedAt` / `deletedAt` | 时间戳。 |
| `serverVersion` | 服务端版本。 |
| `syncStatus` | 移动端本地同步状态，云端不需要该字段。 |

API 当前业务仓储可通过 `BUSINESS_REPOSITORY_MODE=postgres` 切换到 PostgreSQL，覆盖 `workers`、`work_logs` 和 `sync_operations` 的持久化路径。默认开发模式仍可使用内存实现便于快速测试。

### `WorkerAssignment`

首版数据库不单独建立 `worker_assignments` 表，直接使用 `workers.owner_member_id` 表达当前归属关系。

如果后续需要归属历史、多人协作归属或审批流，再单独设计 `WorkerAssignment` 历史表；当前不得为此提前引入项目维度或复杂审批。

### `WorkLog`

一条工人某日记工记录。

| 字段 | 说明 |
| --- | --- |
| `id` | 记工 ID。 |
| `companyId` | 公司 ID。 |
| `workerId` | 工人 ID。 |
| `workDate` | 记工日期，必须保存为 `YYYY-MM-DD`。 |
| `workUnit` | 工作单位。 |
| `remark` | 备注。 |
| `createdBy` | 创建人用户 ID。 |
| `updatedBy` | 更新人用户 ID。 |
| `createdAt` / `updatedAt` / `deletedAt` | 时间戳。 |
| `serverVersion` | 服务端版本。 |
| `syncStatus` | 移动端本地同步状态，云端不需要该字段。 |

PostgreSQL 和 SQLite 均对未软删除记录增加 worker_id + work_date partial unique index；删除记录不阻止同一工人该日期重新记工。插入前仍由业务 service 给出可读的重复提示，数据库索引处理并发竞态。既有重复记录不会自动清理，migration 会失败并要求先人工核对。

### WorkLogAuditEvent

不可变更的记工审计事件，移动端 SQLite 本地保存并进入同步 payload，服务端 PostgreSQL 在同一事务中落库。

| 字段 | 说明 |
| --- | --- |
| id | 客户端生成的稳定事件 ID，用于同步幂等。 |
| companyId | 所属公司。 |
| workLogId | 对应记工记录。 |
| batchId | 可空；相同值的事件属于同一次批量操作。 |
| operatorId | 移动端本地记录当前登录用户；服务端同步时由认证身份重新确定。 |
| targetWorkerId | 目标工人。 |
| workDate | 本次操作针对的业务日期。 |
| operationType | CREATE、UPDATE 或 DELETE。 |
| beforeValue / afterValue | 原值和新值快照，包含日期、工种和普通备注。 |
| reason | 补记/修改/删除原因；常规当天单人创建可空，补记和修改删除必须填写。 |
| createdAt | 操作发生时间；服务端事件使用服务端时间。 |

批量审计使用多个 WorkLogAuditEvent 共用 batchId 进行分组，不另建 WorkLogBatch 主表。每个记工日期/工人的成功项单独提交；重复项和失败项在结果中列明，不覆盖已有值。

## PostgreSQL migration

- Migration runner 为 apps/api/src/db/migrate.ts，记录版本于 worklog_schema_migrations。
- 0001_initial_schema.sql 为幂等基线，可初始化空数据库或和既有 schema 协同。
- 0002_work_log_audit.sql 增加审计事件表和活动日期唯一索引；若存在活动重复值则停止，不丢弃旧数据。
- 运行迁移前必须确认 DATABASE_URL 指向隔离的测试数据库；本轮没有对任何生产数据库执行 migration。

### `SyncOperation`

移动端待同步操作。

| 字段 | 说明 |
| --- | --- |
| `id` | 本地操作 ID。 |
| `clientMutationId` | 客户端幂等 ID。 |
| `companyId` | 公司 ID。 |
| `entityType` | 实体类型。 |
| `entityId` | 实体 ID。 |
| `operation` | `CREATE`、`UPDATE`、`DELETE`。 |
| `payload` | 操作载荷。 |
| `baseServerVersion` | 修改基于的服务端版本。 |
| `status` | 同步状态。 |
| `errorMessage` | 失败原因。 |
| `attemptCount` | 移动端重试次数。 |
| `processedAt` | 云端处理时间。 |
| `createdAt` / `updatedAt` | 时间戳。 |

移动端该表是待同步队列；云端该表用于 `clientMutationId` 幂等处理和结果审计。

API 当前 `sync` repository 可通过 `BUSINESS_REPOSITORY_MODE=postgres` 持久化已处理 mutation 结果，避免服务端重启后丢失幂等判断。

### `SyncConflict`

同步冲突记录。

| 字段 | 说明 |
| --- | --- |
| `id` | 冲突 ID。 |
| `companyId` | 公司 ID，可为空以兼容账号级冲突。 |
| `entityType` | 冲突实体类型。 |
| `entityId` | 冲突实体 ID。 |
| `localPayload` | 本地变更摘要。 |
| `serverPayload` | 服务端数据摘要。 |
| `baseServerVersion` | 本地修改基于的版本。 |
| `serverVersion` | 当前服务端版本。 |
| `reason` | 冲突原因。 |
| `resolvedAt` | 解决时间，未解决为空。 |
| `createdAt` / `updatedAt` | 时间戳。 |

### `Backup`

完整本地备份包。

| 字段 | 说明 |
| --- | --- |
| `version` | 备份格式版本。 |
| `createdAt` | 备份时间。 |
| `company` | 公司数据。 |
| `members` | 成员数据。 |
| `workers` | 工人数据。 |
| `workerAssignments` | 工人归属数据。 |
| `workLogs` | 记工数据。 |
| `syncMetadata` | 可选同步元数据。 |

恢复前必须预览数量、覆盖范围和风险，不得静默覆盖。

## 明确不建模

首版不建模以下内容：

- 多公司切换。
- 项目维度管理。
- 自动工资结算规则引擎。
- 支付或会员系统。
- 复杂审批流程。
- 完整 Web 管理后台。

## 当前实现：工人管理数据落点

- 移动端 Worker 管理页直接使用本地 SQLite 运行时表：`workers`、`work_logs`、`sync_operations`，字段与 `apps/mobile/src/db/schema.ts` 保持同名语义。
- 工人记录保存 `id`、`company_id`、`name`、`phone`、`owner_member_id`、`remark`、`created_by`、`updated_by`、`created_at`、`updated_at`、`deleted_at`、`server_version`、`sync_status`。
- `owner_member_id` 可为空，表示未分配；非空时表示归属某个 `TEAM_LEADER` 成员。
- 工人删除使用 `deleted_at` 软删除；历史 `work_logs` 不随工人删除被硬删除。
- 工人详情统计从本地 `work_logs` 读取未删除记录计算，不新增统计快照表；日期范围统计使用 `work_date >= startDate` 与 `work_date <= endDate` 的包含式过滤。
- 工人详情历史记录展示 `work_date`、`work_unit`、`remark`、`sync_status` 和更新时间，统计时通过 shared `summarizeWorkUnits` 汇总工日和工种计数。
- API 当前 Worker 模块使用内存仓储承载端点和权限测试；后续接 PostgreSQL 仓储时应映射到既有 `workers` schema，不新增项目维度或工资结算表。

## 当前实现：单人工记录入数据落点

- 移动端单人工记录入使用本地 SQLite `work_logs` 表，字段为 `id`、`company_id`、`worker_id`、`work_date`、`work_unit`、`remark`、`created_by`、`updated_by`、`created_at`、`updated_at`、`deleted_at`、`server_version`、`sync_status`。
- `work_date` 是业务日期字符串，必须符合 `YYYY-MM-DD`；不得用时间戳替代业务日期。
- `work_unit` 只允许 `HALF_DAY`、`FULL_DAY`、`OVERTIME_HALF_DAY`。
- 同一 `worker_id + work_date` 的未删除记录按业务规则唯一；当前通过服务层查询显式拦截重复，而不是静默插入或覆盖。
- API 当前 Work Logs 模块使用内存仓储承载端点和权限测试；后续接 PostgreSQL 仓储时应映射到既有 `work_logs` schema，不新增项目、小时工资或薪资结算字段。

## 当前实现：月度汇总数据落点

- 月度汇总不新增表，也不保存统计快照；页面每次从本地 `workers` 与 `work_logs` 读取当前角色可见范围后即时计算。
- 月份输入为 `YYYY-MM`，shared helper 会转换为该月 `startDate` 与 `endDate`。
- 统计使用 `work_logs.work_date` 字符串做包含式范围过滤；因此业务日期必须继续保持 `YYYY-MM-DD`。
- 工日汇总复用 `packages/shared` 的 `summarizeWorkUnits`，不新增工资、项目或结算字段。

## 当前实现：导出数据落点

- 导出不新增表，也不保存导出任务；移动端按需从本地 `workers`、`work_logs` 和当前公司成员列表生成 CSV。
- 导出范围使用 `work_logs.work_date` 字符串做包含式过滤。
- 归属组长来自 `workers.owner_member_id` 对应的公司成员手机号。
- 记录人来自 `work_logs.created_by` 对应的公司成员手机号；找不到成员时保留原始用户 ID。
- 导出工日数复用 `packages/shared` 的 `getWorkUnitValue`，工种展示名复用 `getWorkUnitLabel`。

## 当前实现：完整本地备份数据落点

备份文件结构校验 schema 位于 packages/shared/src/schemas/index.ts 的 localBackupFileSchema。版本 2 包含 workLogAuditEvents，并仍可读取版本 1（按无审计事件兼容）。
- 移动端备份仓储位于 `apps/mobile/src/features/backup/localBackupRepository.ts`，直接读取本地 SQLite 的 `workers`、`work_logs`、`sync_operations`、`sync_conflicts`、`backup_metadata`。
- 备份文件包含公司和成员快照，但不把登录 token、安全存储 key、密码哈希或短信验证码写入备份。
- `backup_metadata` 用于记录导出与恢复审计，字段包含备份版本、文件名、创建人、实体数量、是否包含待同步操作和恢复状态。
- 恢复只对当前公司 ID 生效；若备份所属公司与当前公司不一致，移动端服务层会阻止恢复，避免跨公司数据污染。
- 恢复时会替换当前公司的 `workers`、`work_logs`、`sync_conflicts`、`backup_metadata`，并清空当前公司的 `sync_operations` 活跃队列。
- 恢复不会把备份中的 `sync_operations` 重新插入活跃队列；备份文件保留这些记录仅用于预览、审计和后续人工判断。
- 恢复时 `PENDING` / `FAILED` 业务记录会重算为 `LOCAL_ONLY`，`SYNCED` 与 `CONFLICT` 状态保留。

## 当前实现补充：同步元数据表

移动端本地 SQLite 新增 `sync_metadata`，按 `company_id` 保存同步游标和最近成功同步时间：

- `company_id`：公司 ID，首版仍保持单公司协作，不提供多公司切换入口。
- `last_pull_cursor`：最近一次成功拉取后服务端返回的游标，目前使用服务端时间戳。
- `last_successful_sync_at`：最近一次 push/pull 闭环完成时间。
- `updated_at`：本地同步元数据更新时间。

`sync_metadata` 只存在于移动端本地库，用于离线状态页和增量拉取；API 云端不需要保存移动端设备级游标。恢复备份时不会把旧同步队列自动推送到云端，恢复后的 `LOCAL_ONLY` 记录也不会被当前同步服务自动入队。
