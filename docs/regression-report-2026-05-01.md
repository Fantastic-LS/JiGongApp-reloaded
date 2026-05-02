# 回归审计报告 2026-05-01

## 审计范围

本次审计覆盖账号、公司协作与权限、工人管理、记工、统计、导出、备份恢复、离线同步与通用 UX 状态。测试角色覆盖 `MAIN_BOSS`、`DEPUTY_BOSS`、`TEAM_LEADER`。

本次仅执行审计和文档更新，不实现修复。

## 自动化检查基线

已执行：

```bash
corepack pnpm -r --if-present typecheck
corepack pnpm -r --if-present lint
corepack pnpm -r --if-present test
```

结果：

- TypeScript 类型检查通过。
- lint 通过。
- `packages/shared` 与 `apps/api` 测试通过。
- `apps/mobile` 当前没有测试文件，测试命令通过来自 `--passWithNoTests`，不能代表移动端关键流程已有自动化覆盖。

## 严重程度定义

- `Critical`: 阻断生产发布，可能造成数据丢失、权限绕过、认证失效或核心业务不可用。
- `High`: 应在发布前修复，影响核心流程稳定性或安全性。
- `Medium`: 可带限制发布，但需要明确说明和补偿验证。
- `Low`: 体验、文案、配置或预期管理问题。

## 关键结论

当前实现不建议直接作为生产版本发布。主要阻断点是 API 仍使用内存仓储、移动端本地业务写入与同步队列入队未证明原子性、旧会话失效没有在移动端全局强制登出，以及移动端关键流程缺少自动化回归测试。

权限模型整体集中在 `packages/shared`，并在 API 服务层执行校验；本次未发现明显“仅靠前端隐藏”的权限实现。离线优先的主流程已具备本地保存和入队基础，但同步冲突目前偏“标记可见”，缺少完整用户处理闭环。

## 问题清单

| ID | 严重级别 | 影响角色 | 模块 | 问题 | 证据 | 建议修复 |
| --- | --- | --- | --- | --- | --- | --- |
| REG-001 | Critical | 全部角色 | API / 数据持久化 / 同步 | API 账号、公司、工人、记工、同步幂等状态仍基于内存仓储，服务重启会丢失云端数据和 `clientMutationId` 幂等记录。 | `apps/api/src/modules/auth/repository.ts`、`apps/api/src/modules/companies/repository.ts`、`apps/api/src/modules/workers/repository.ts`、`apps/api/src/modules/work-logs/repository.ts`、`apps/api/src/modules/sync/repository.ts` 使用 `Map` 或数组保存状态。 | 发布前接入 PostgreSQL 持久化仓储，并用迁移约束唯一索引、软删除、版本号、同步幂等键。至少对非生产内存模式做显式环境门禁和启动警告。 |
| REG-002 | High | 全部角色 | Mobile / Worker / WorkLog / Sync | 本地业务写入与 `sync_operations` 入队分成两个步骤，未看到事务包裹。崩溃或 SQLite 错误发生在业务写入后、入队前时，会产生永不同步的本地数据。 | `apps/mobile/src/features/worker/localWorkerRepository.ts` 与 `apps/mobile/src/features/work-log/localWorkLogRepository.ts` 中 create/update/delete 先写业务表，再单独 `insertSyncOperation`。 | 为工人和记工的本地 mutation 增加事务：业务表变更、同步状态、队列记录必须同事务提交；失败时整体回滚。 |
| REG-003 | High | 全部角色 | Auth / Session / Sync | 密码修改后的旧会话在 API 侧会失效，但移动端同步、公司等非 auth 请求收到 `SESSION_INVALID` 或 401 后只展示错误，未全局清理登录态并跳回登录。 | `apps/mobile/src/features/auth/AuthSessionContext.tsx` 只在刷新当前会话失败或本机改密时清理；`apps/mobile/src/features/sync/SyncContext.tsx` 对 sync 错误只设置错误状态。 | 建立统一 API 错误处理：任何模块收到 401、`SESSION_INVALID`、`TOKEN_INVALID` 时触发本地 token 清理和 auth 状态刷新；登出 API 失败也应优先清理本地安全存储。 |
| REG-004 | High | 全部角色 | Mobile / QA | 移动端无自动化测试覆盖。账号刷新、权限可见性、本地 SQLite mutation、同步队列、导出、备份、UX 状态均依赖人工验证。 | `corepack pnpm -r --if-present test` 输出 `apps/mobile` 无测试文件。 | 增加移动端服务层与关键组件测试，优先覆盖 auth 状态、worker/work-log 本地仓储、sync queue、dashboard/monthly/export/backup 计算与权限分支。 |
| REG-005 | Medium | 全部角色 | Sync / Conflict | 同步冲突不会被静默覆盖，安全性可接受，但目前缺少冲突列表、详情和显式解决动作，冲突记录可能长期停留。 | `apps/mobile/src/features/sync/localSyncRepository.ts` 写入 `sync_conflicts` 并标记 `CONFLICT`；`apps/mobile/src/features/sync/screens/SyncStatusScreen.tsx` 仅展示状态说明。 | 增加冲突中心：列出冲突记录、展示本地/云端版本、提供“保留本地 / 使用云端 / 手动修改后重试”等显式动作。 |
| REG-006 | Medium | `MAIN_BOSS`、`DEPUTY_BOSS`，以及需要云端统计的用户 | API / Statistics / Export / Backup | API 的统计、导出、备份模块仍是通用 shell。移动端已有本地能力，但云端 API 能力不完整。 | `apps/api/src/modules/statistics/service.ts`、`apps/api/src/modules/exports/service.ts`、`apps/api/src/modules/backups/service.ts` 仍调用通用 `createModuleService`。 | 明确 v1 是否只支持移动端本地统计/导出/备份；若 API 也作为正式能力，需要补齐服务、权限校验和测试。 |
| REG-007 | Medium | 全部角色 | Mobile / Runtime Config | 移动端 API 默认地址为 `http://127.0.0.1:3000`，真机调试或生产包如果未设置 `EXPO_PUBLIC_API_BASE_URL` 会连接设备自身 localhost。 | auth、company、sync API 客户端均有本地默认 base URL。 | README 和发布检查中强制配置环境变量；真机场景使用局域网或生产域名；可在非 web 环境检测默认 localhost 并显示配置错误。 |
| REG-008 | Low | 需要导出文件的角色 | Export / 文案预期 | 当前导出为 Excel 可打开的 CSV，不是真正 `.xlsx` 工作簿。若用户预期“Excel 导出”就是 xlsx，可能产生交付预期偏差。 | `apps/mobile/src/features/export/exportService.ts` 生成 `text/csv` 与 `.csv` 文件；文档已标注为 Excel-compatible CSV。 | 保持 CSV 时，UI 和文档统一写“CSV（Excel 可打开）”；若必须交付 xlsx，增加 xlsx 生成器并补测试。 |

## 流程覆盖结果

### 账号流程

已覆盖代码路径：注册、密码登录、验证码登录、忘记密码、重置密码、登录后修改密码、登出、当前会话刷新。

观察结果：

- 密码未明文保存，API 使用哈希并有会话版本概念。
- 验证码有过期与尝试限制，当前代码未发现打印验证码到日志的直接问题。
- 本机修改密码后会清理本地会话。
- 旧设备强制重新登录存在移动端全局处理缺口，见 `REG-003`。

建议手工验证：

1. 设备 A、设备 B 同账号登录。
2. 设备 A 修改密码。
3. 设备 B 执行前台恢复、手动同步、进入公司成员页、进入工人页。
4. 期望设备 B 立即清理会话并回到登录页，而不是只显示同步失败。

### 公司与权限流程

已覆盖代码路径：创建公司、按手机号邀请、接受邀请、成员列表、角色管理、移除成员、权限 helper 与 API 服务层校验。

观察结果：

- `MAIN_BOSS` 邀请和成员管理权限路径清晰。
- 邀请目标角色限定为 `DEPUTY_BOSS` 或 `TEAM_LEADER`，未见多公司切换扩展。
- `DEPUTY_BOSS` 和 `TEAM_LEADER` 不能管理成员，符合边界。
- 需要持续用 API 级测试证明“前端隐藏之外”的权限拒绝仍成立。

建议手工验证：

1. `MAIN_BOSS` 创建公司，邀请 `DEPUTY_BOSS` 与 `TEAM_LEADER`。
2. 被邀请账号登录后查看待处理邀请并接受。
3. `DEPUTY_BOSS` 尝试邀请、改角色、移除成员，期望 API 拒绝。
4. `TEAM_LEADER` 尝试访问成员管理入口或直接调用接口，期望 API 拒绝。

### 工人管理流程

已覆盖代码路径：创建、编辑、搜索、按队长过滤、未分配过滤、详情、软删除、队长作用域。

观察结果：

- 角色可见性以共享权限函数和本地查询条件共同控制。
- `TEAM_LEADER` 只能看到自己名下工人，不能删除工人，不能改归属。
- 工人删除有确认弹窗，符合 UX 要求。
- 本地 mutation 与同步入队原子性需要修复，见 `REG-002`。

建议手工验证：

1. `MAIN_BOSS` 创建未分配工人，并分配给不同 `TEAM_LEADER`。
2. `TEAM_LEADER A` 搜索、查看详情、编辑自己工人。
3. `TEAM_LEADER A` 尝试查看或编辑 `TEAM_LEADER B` 的工人，期望不可见或被 API 拒绝。
4. 离线创建、编辑、删除工人后查看 UI 立即更新，并检查待同步数量增加。

### 记工流程

已覆盖代码路径：单人记工、批量记工、历史补工、编辑记录、删除记录、重复日期处理、软删除、队长作用域。

观察结果：

- 业务日期使用 `YYYY-MM-DD`。
- 工作单位使用共享枚举，未引入项目、小时工资或结算规则。
- 删除记录有确认。
- 重复 worker/date 行为已有显式处理入口，不是静默重复创建。
- 与工人相同，本地 mutation 与同步入队需要事务化，见 `REG-002`。

建议手工验证：

1. 对同一工人同一日期创建记录，确认重复处理弹窗或冲突列表行为。
2. 批量记工选择大量工人，确认大批量提示、进度和完成反馈。
3. `TEAM_LEADER` 批量选择时只能看到自己名下工人。
4. 离线新增、编辑、删除记录后重启 app，确认本地数据与同步队列仍一致。

### 统计流程

已覆盖代码路径：dashboard、工人详情统计、月汇总。

观察结果：

- 统计从本地数据库计算，符合离线可用要求。
- 角色可见性按本地 worker scope 过滤。
- `HALF_DAY`、`FULL_DAY`、`OVERTIME_HALF_DAY` 计算复用共享 helper。
- API 统计模块仍未形成正式云端能力，见 `REG-006`。

建议手工验证：

1. 分别用三种角色查看今日统计，确认队长只统计自己工人。
2. 为同一工人录入半天、一天、加班半天，确认详情统计总工日、记录数、加班数、备注数和平均值。
3. 切换上月、本月、下月，确认月汇总日期边界包含整月。

### 导出与备份流程

已覆盖代码路径：单工人导出、全部导出、日期范围导出、完整备份、备份预览、恢复确认。

观察结果：

- 导出权限遵循共享 helper；当前全部导出只允许具备全量导出权限的角色。
- 导出不应包含无权限工人，这一点需要手工和自动化继续覆盖。
- 备份恢复要求角色权限，并有预览与确认；当前策略强调本地替换，不直接危险覆盖云端。
- 文件格式是 CSV 而不是 xlsx，见 `REG-008`。

建议手工验证：

1. `MAIN_BOSS` 导出全量和日期范围，检查字段、文件名、日期范围。
2. `TEAM_LEADER` 尝试全量导出，期望被阻止。
3. `TEAM_LEADER` 如产品允许单工人导出，需先确认权限策略；当前实现偏严格。
4. 用合法备份文件执行预览和恢复确认，用损坏文件确认校验失败且不写入。

### 离线同步流程

已覆盖代码路径：离线创建、mutation 后入队、手动同步、登录后同步、前台同步、失败状态、冲突标记。

观察结果：

- 本地优先保存与待同步队列存在。
- 同步状态可展示最后同步时间、待同步数量、失败数量和冲突提示。
- API pull/push 有权限作用域，但 API 持久化仍是内存实现，见 `REG-001`。
- 冲突不静默覆盖，但缺少完整解决流程，见 `REG-005`。

建议手工验证：

1. 断网创建工人和记工，确认不阻塞保存。
2. 恢复网络后手动同步，确认待同步数量归零。
3. 登录后触发同步，确认拉取可见范围内数据。
4. 人为制造本地与云端版本冲突，确认不会静默覆盖，并能在同步状态页看到冲突。

### UX 状态

已覆盖代码路径：登录、工人表单、记工表单、列表、详情、成员管理、邀请、删除确认、loading/empty/error 组件。

观察结果：

- 常见 loading、empty、error、confirm 组件已存在并被多处使用。
- 密码显示/隐藏与删除确认已覆盖关键路径。
- 移动端无自动化测试，键盘遮挡、慢刷新、列表加载失败等历史 UX 问题仍需依赖真机手工回归，见 `REG-004`。

建议手工验证：

1. iOS/Android 小屏设备打开所有 auth 表单，确认键盘不遮挡提交按钮和输入框。
2. 登录成功后立即进入 dashboard、账号页、公司页，确认状态刷新无明显延迟。
3. 工人和记工 create/edit/delete 后确认 UI 立即反馈。
4. 对所有空数据页面和异常请求页面确认文案和重试入口。

## 发布前建议顺序

1. 先修复 `REG-001`，否则云端协作、同步、账号状态都没有生产级数据安全基础。
2. 再修复 `REG-002` 和 `REG-003`，避免离线数据丢同步和旧会话继续停留。
3. 补移动端关键自动化测试，至少覆盖本地仓储、同步队列、权限分支和统计导出计算。
4. 补齐或明确 API 统计、导出、备份边界。
5. 再进行三角色真机手工回归。
