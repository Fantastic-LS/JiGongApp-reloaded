# 发布就绪检查报告 2026-05-01

## 结论

发布结论：`NOT READY`。

当前代码通过类型检查、lint、API 构建和现有自动化测试，但不建议进入生产发布。本轮已补 API 运行时安全门禁、PostgreSQL client 基础、auth PostgreSQL repository、company/member/invitation PostgreSQL repository、`.env.example` 和 README 现状说明；剩余阻断原因集中在 worker、work-log、sync 仓储仍未真正切换 PostgreSQL、移动端本地 mutation 与同步队列缺少事务保证、旧会话失效未全局强制重新登录、移动端缺少有效自动化测试和移动端 release 构建流程缺失。

## 本次检查范围

- 账号安全：注册、密码登录、验证码登录、忘记密码、修改密码、旧会话失效。
- 角色权限：`MAIN_BOSS`、`DEPUTY_BOSS`、`TEAM_LEADER`。
- 工人可见性：队长归属、老板全量、未分配工人。
- 记工正确性：单人、批量、历史补工、编辑、删除、重复日期。
- 统计正确性：Dashboard、工人详情、月度汇总。
- 导出与备份：权限、范围、文件格式、恢复安全。
- 离线同步：失败、冲突、登录后同步、前台同步、手动同步。
- 移动端 UX：loading、empty、error、确认弹窗、键盘避让。
- 发布配置：环境变量、构建脚本、README、发布检查文档。

## 命令结果

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `corepack pnpm -r --if-present typecheck` | 通过 | 首次沙箱执行因 Corepack 读取用户目录元数据被拒绝，按规则升级权限后通过。 |
| `corepack pnpm -r --if-present lint` | 通过 | `packages/config`、`packages/shared`、`apps/api`、`apps/mobile` 均通过。 |
| `corepack pnpm -r --if-present test` | 通过但有限 | `packages/shared` 17 个测试通过，`apps/api` 27 个测试通过；`apps/mobile` 无测试文件，属于空通过。 |
| `corepack pnpm --filter @worklog/api build` | 通过 | API TypeScript 构建成功，`apps/api/dist/apps/api/src/index.js` 存在。 |

## 本轮已完成的发布安全底座

- 新增 `.env.example`，列出 `DATABASE_URL`、`ALLOW_DEV_VERIFICATION_CODE`、`ALLOW_IN_MEMORY_REPOSITORIES`、`EXPO_PUBLIC_API_BASE_URL` 等关键配置。
- 更新 `README.md`，移除“仅初始化 / 只有模块壳”的过期描述，并明确当前仍非生产就绪。
- 新增 API runtime config，生产环境会阻止默认内存仓储误启动，并禁止生产开启 `ALLOW_DEV_VERIFICATION_CODE`。
- 健康检查新增 runtime 信息，暴露当前 repository 模式、`DATABASE_URL` 是否配置和 release blockers。
- 新增 PostgreSQL client 工厂。
- auth repository 已支持 `AUTH_REPOSITORY_MODE=postgres`，覆盖用户、验证码、会话和登录失败频控持久化。
- company repository 已支持 `COMPANY_REPOSITORY_MODE=postgres`，覆盖公司、成员和邀请持久化。

未执行：

- 未执行 Expo 真机或模拟器启动。
- 未执行移动端 release build，因为当前 `apps/mobile/package.json` 没有 release/EAS 构建脚本，`apps/mobile/app.json` 也只有最小 Expo 配置。
- 未执行真实 PostgreSQL 迁移或数据库连接验证；当前仅完成 repository 代码路径和类型验证。

## Release Blockers

| ID | 严重级别 | 影响角色 | 影响模块 | 问题 | 需要检查的文件 | 建议修复 |
| --- | --- | --- | --- | --- | --- | --- |
| RDY-001 | Blocker | 全部角色 | API / 数据持久化 / Sync | auth 与 company 仓储已支持 PostgreSQL，但 worker、work-log、sync 仍使用内存 `Map` 或数组，进程重启仍会丢失工人、记工和同步幂等状态。 | `apps/api/src/modules/workers/repository.ts`、`apps/api/src/modules/work-logs/repository.ts`、`apps/api/src/modules/sync/repository.ts`、`apps/api/src/db/schema.ts` | 继续将 worker、work-log、sync repository 切到 PostgreSQL；为 `clientMutationId`、业务软删除、版本字段补数据库约束和迁移；禁止生产环境启动内存业务仓储。 |
| RDY-002 | Blocker | 全部角色 | Mobile / Offline / Sync | 工人和记工本地写入与 `sync_operations` 入队不是同一事务；崩溃或 SQLite 写入失败可能造成本地数据永不同步。 | `apps/mobile/src/features/worker/localWorkerRepository.ts`、`apps/mobile/src/features/work-log/localWorkLogRepository.ts`、`apps/mobile/src/features/sync/localSyncRepository.ts` | 对 create/update/delete 使用事务包裹业务表、同步状态和队列写入；失败时整体回滚，并补仓储级测试。 |
| RDY-003 | Blocker | 全部角色 | Auth / Mobile API Client / Sync | 修改密码后旧 token 在 API 侧会失效，但移动端非 auth 请求收到 401 或 `SESSION_INVALID` 时只显示错误，没有全局清理会话并跳回登录。 | `apps/mobile/src/features/auth/AuthSessionContext.tsx`、`apps/mobile/src/features/auth/authApi.ts`、`apps/mobile/src/features/company/companyApi.ts`、`apps/mobile/src/features/sync/syncApi.ts`、`apps/mobile/src/features/sync/SyncContext.tsx` | 建立统一 auth error handler；任意 API 模块收到 401、`SESSION_INVALID`、`TOKEN_INVALID` 时清理 SecureStore token、刷新 auth 状态并进入登录页。 |
| RDY-004 | Blocker | 全部角色 | Mobile / QA | 移动端无有效自动化测试。发布核心路径依赖手工验证，无法防止账号状态、权限可见性、SQLite、本地同步、导出、备份和 UX 回归。 | `apps/mobile/package.json`、`apps/mobile/src/features/**` | 移除空通过风险，至少补 auth 状态、worker/work-log repository、sync queue、statistics/export/backup 服务层测试；UI 关键路径用组件或端到端测试补充。 |
| RDY-005 | Blocker | 全部角色 | Mobile Release Build | 移动端缺少 release 构建脚本和 EAS/原生发布配置；`app.json` 只有最小信息，没有包名、bundle id、图标、权限说明或更新策略。 | `apps/mobile/package.json`、`apps/mobile/app.json` | 增加正式构建流程文档和脚本；补齐 Expo/EAS 发布配置；发布前在 iOS/Android 真机或模拟器完成安装验证。 |

## High Risk / Non-Blocking Issues

| ID | 严重级别 | 影响角色 | 影响模块 | 问题 | 需要检查的文件 | 建议修复 |
| --- | --- | --- | --- | --- | --- | --- |
| RDY-008 | High | 全部角色 | Sync / Conflict | 同步冲突当前只暴露状态和记录，不提供用户可执行的冲突解决流程。安全上没有静默覆盖，但长期使用会卡住冲突数据。 | `apps/mobile/src/features/sync/localSyncRepository.ts`、`apps/mobile/src/features/sync/screens/SyncStatusScreen.tsx`、`docs/sync-strategy.md` | 发布说明标明“冲突只展示不解决”，或补冲突列表、详情、保留本地/使用云端/手动处理后重试。 |
| RDY-009 | High | `MAIN_BOSS`、`DEPUTY_BOSS` | API / Statistics / Export / Backup | API 的 statistics、exports、backups 模块仍是通用模块壳；移动端本地功能可用，但云端 API 能力不完整。 | `apps/api/src/modules/statistics/service.ts`、`apps/api/src/modules/exports/service.ts`、`apps/api/src/modules/backups/service.ts` | 明确 v1 是否只发布移动端本地统计/导出/备份；若云 API 属于发布范围，需要实现服务、权限和测试。 |
| RDY-010 | High | 全部角色 | Mobile Runtime Config | 移动端 API 默认地址仍是 `http://127.0.0.1:3000`，虽然已有 `.env.example` 和 README 说明，但应用本身尚未在真机/生产构建中阻止默认 localhost。 | `apps/mobile/src/features/auth/authApi.ts`、`apps/mobile/src/features/company/companyApi.ts`、`apps/mobile/src/features/sync/syncApi.ts` | 生产构建必须显式配置 API 地址；可在移动端检测默认 localhost 并提示配置错误。 |
| RDY-011 | Medium | 需要导出文件的角色 | Export | 导出是 CSV，不是真正 `.xlsx`。文档已说明是 Excel 可打开 CSV，但产品沟通中容易被理解为 Excel 工作簿。 | `apps/mobile/src/features/export/exportService.ts`、`docs/export-format.md`、`docs/product-requirements.md` | UI、README 和验收口径统一为“CSV（Excel 可打开）”；如必须交付 xlsx，后续单独实现，不在发布前临时混入。 |
| RDY-012 | Medium | 全部角色 | Mobile UX | 键盘避让、真机滚动、弱网反馈、分享面板、备份粘贴大 JSON 等体验未被自动化覆盖。 | `apps/mobile/src/shared/ui/PageContainer.tsx`、`apps/mobile/src/features/auth/screens/*`、`apps/mobile/src/features/backup/screens/BackupRestoreScreen.tsx` | 发布前执行 iOS/Android 真机手工回归，并把结果记录到发布记录；后续补端到端测试。 |

## 已确认较稳定的区域

- 共享权限 helper 已覆盖三种角色测试，文件：`packages/shared/src/permissions/index.ts`、`packages/shared/src/__tests__/permissions.test.ts`。
- 工作单位与统计值复用共享 helper，文件：`packages/shared/src/workdays/index.ts`、`packages/shared/src/__tests__/workdays.test.ts`。
- API 侧 worker、work-log、company、sync 服务均有权限校验路径，文件：`apps/api/src/modules/workers/service.ts`、`apps/api/src/modules/work-logs/service.ts`、`apps/api/src/modules/companies/*`、`apps/api/src/modules/sync/service.ts`。
- 删除工人、删除记工、备份恢复具备确认 UI，文件：`apps/mobile/src/features/worker/screens/WorkerManagementScreen.tsx`、`apps/mobile/src/features/work-log/screens/SingleWorkLogScreen.tsx`、`apps/mobile/src/features/backup/screens/BackupRestoreScreen.tsx`。
- 备份恢复采用 `LOCAL_REPLACE_NO_CLOUD_PUSH`，不会自动覆盖云端，文件：`apps/mobile/src/features/backup/backupService.ts`、`apps/mobile/src/features/backup/localBackupRepository.ts`。

## 发布前必做验证

1. API 启用 `AUTH_REPOSITORY_MODE=postgres` 与 `COMPANY_REPOSITORY_MODE=postgres` 后，创建账号、公司和邀请，重启 API 后确认数据仍存在；worker/work-log/sync 迁移后再扩展到工人与记工。
2. 两台设备同账号登录，设备 A 修改密码，设备 B 触发任意 API 请求后必须强制重新登录。
3. 断网创建、编辑、删除工人与记工，重启 app 后确认业务表和 `sync_operations` 一致。
4. 使用三种角色分别验证 worker 可见性、work-log 可见性、export/backup 权限。
5. 人为制造同步失败和冲突，确认不会静默覆盖，并确认用户能理解下一步处理。
6. 真机配置非 localhost 的 `EXPO_PUBLIC_API_BASE_URL`，完成登录、同步、导出分享和备份恢复预览。
7. 按最终 README 从零安装依赖、启动 API、启动移动端，确认文档不再描述初始化占位状态。
