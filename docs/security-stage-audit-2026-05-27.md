# 安全与阶段审查报告 2026-05-27

## 范围

本次审查基于当前工作树、现有 `docs`、移动端与 API 代码、以及实际执行的工程检查命令，目标是回答三件事：

1. 当前代码是否存在安全或数据安全隐患。
2. app 当前开发到什么阶段。
3. app 当前已经具备哪些功能。

本次没有修改业务代码，仅新增审查文档。

## 执行结果

已执行：

```bash
corepack pnpm -r --if-present typecheck
corepack pnpm -r --if-present lint
corepack pnpm -r --if-present test
corepack pnpm --filter @worklog/api build
```

结果：

- `typecheck` 通过。
- `lint` 通过。
- `test` 通过，但 `apps/mobile` 仍是 `--passWithNoTests` 的空通过。
- `@worklog/api build` 通过。

未执行：

- `pnpm audit` 未执行。当前运行环境把它判定为会向第三方服务发送依赖图元数据，属于需要用户显式批准的外部数据披露操作。
- Expo 真机或模拟器联调未执行。
- 真实 PostgreSQL 集成与迁移验证未执行。

## 本轮已修复

- 移动端现在会在公司协作和同步路径收到 `SESSION_INVALID` / `TOKEN_INVALID` 时统一清理本地 token，退出登录也会优先清理本地会话状态。
- `localWorkerRepository` 和 `localWorkLogRepository` 的 create/update/delete 已经改为事务提交，业务表写入与 `sync_operations` 入队不再分离。
- API `workers`、`work-logs`、`sync` 仓储已补 PostgreSQL 实现，并通过 `BUSINESS_REPOSITORY_MODE=postgres` 接入配置切换。
- API `statistics`、`exports`、`backups` 已从壳模块补成真实服务接口，并加入自动化测试。

## 阶段结论

当前阶段更准确地说是：**首版 alpha，核心业务流程已接通，但仍明确不具备生产发布条件**。

判断依据：

- 发布文档已经明确给出 `NOT READY` 结论。到当前为止，业务仓储 PostgreSQL 代码路径、移动端本地事务化、会话失效收口，以及原先的 statistics / exports / backups 壳模块都已补上；剩余硬阻断主要变成真实 PostgreSQL 集成验证、移动端自动化测试深度、以及 release 构建链路缺失。
- `README.md` 已明确写明“已有首版实现路径”，说明它已经不是纯初始化壳。
- `apps/mobile/src/app` 下已有完整业务路由，`apps/mobile/src/features` 下已有对应 screen、service、repository。
- `apps/api/src/modules` 下 auth、companies、invitations、members、permissions、workers、work-logs、sync 已有真实实现；但 `statistics`、`exports`、`backups`、`users` 仍保留通用 module shell 形态。

可以把它理解为：

- 不是“原型壳”。
- 也不是“可发布 beta”。
- 更像“功能可演示、可联调、可继续补洞的首版内部验证状态”。

## 安全与数据安全结论

### 1. `Resolved`：旧会话失效已在移动端公司/同步路径统一收口

风险：

- API 仍然在服务端拒绝旧 token。
- 移动端现在除了启动刷新当前会话外，也会在公司协作和同步路径收到会话失效错误时统一触发 `invalidateSession()`。
- 退出登录即使服务端请求失败，也会优先清理本地 token，避免本机停留在伪登录态。

影响：

- 改密或重置密码后，旧设备在触发公司协作或同步请求时会回到匿名态，不再停留在“看起来已登录、但业务请求持续报错”的半失效状态。
- 这仍建议后续扩展到所有新增远程 API client，但当前仓库里的非 auth 远程路径已经收口到位。

证据：

- [apps/api/src/modules/auth/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/service.ts:104>)
- [apps/api/src/modules/auth/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/service.ts:117>)
- [apps/api/src/modules/auth/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/service.ts:225>)
- [apps/mobile/src/features/auth/AuthSessionContext.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/auth/AuthSessionContext.tsx:126>)
- [apps/mobile/src/features/auth/sessionInvalidation.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/auth/sessionInvalidation.ts:1>)
- [apps/mobile/src/features/company/CompanyAccessContext.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/company/CompanyAccessContext.tsx:107>)
- [apps/mobile/src/features/sync/SyncContext.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/sync/SyncContext.tsx:91>)

### 2. `Resolved`：worker/work-log 本地写入与同步入队已事务化

风险：

- 工人与记工的 create/update/delete 现在都通过统一事务 helper 提交。
- 业务表写入和 `sync_operations` 入队被包在同一事务里。
- 如果第二步失败，会整体回滚，不再留下“业务数据已落盘但队列缺失”的状态。

影响：

- 这次修复消除了最直接的数据一致性缺口。
- 后续仍需要真实离线/崩溃场景联调，但代码路径已经符合本地优先事务要求。

证据：

- [apps/mobile/src/db/transaction.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/db/transaction.ts:1>)
- [apps/mobile/src/features/worker/localWorkerRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/worker/localWorkerRepository.ts:303>)
- [apps/mobile/src/features/worker/localWorkerRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/worker/localWorkerRepository.ts:389>)
- [apps/mobile/src/features/worker/localWorkerRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/worker/localWorkerRepository.ts:416>)
- [apps/mobile/src/features/work-log/localWorkLogRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/work-log/localWorkLogRepository.ts:271>)
- [apps/mobile/src/features/work-log/localWorkLogRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/work-log/localWorkLogRepository.ts:331>)
- [apps/mobile/src/features/work-log/localWorkLogRepository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/work-log/localWorkLogRepository.ts:377>)

### 3. `Mitigated`：API 业务持久化代码路径已补齐，但真实 PostgreSQL 集成仍未验证

风险：

- 账号仓储、公司协作仓储，以及现在新增的 `workers`、`work-logs`、`sync` 仓储都已支持 PostgreSQL 切换。
- `sync` 的 `clientMutationId` 幂等结果也已支持通过 `sync_operations.result_payload` 持久化。
- 但当前仍缺真实 PostgreSQL 环境下的集成验证，因此还不能把这项视为发布已验证完成。

影响：

- 代码层面已经消除了“进程重启一定丢失工人、记工、幂等结果”的内存限定实现。
- 现在剩余风险从“实现缺失”下降为“真实数据库路径尚未验实”。

证据：

- [apps/api/src/config/runtime.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/config/runtime.ts:25>)
- [apps/api/src/config/runtime.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/config/runtime.ts:46>)
- [apps/api/src/modules/auth/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/repository.ts:663>)
- [apps/api/src/modules/companies/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/companies/repository.ts:893>)
- [apps/api/src/modules/workers/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/workers/repository.ts:457>)
- [apps/api/src/modules/work-logs/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/work-logs/repository.ts:322>)
- [apps/api/src/modules/sync/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/sync/repository.ts:94>)

### 4. `High`：默认运行配置仍偏开发态，误配风险明显

风险：

- `.env.example` 默认仍是 `AUTH_REPOSITORY_MODE=memory`、`COMPANY_REPOSITORY_MODE=memory`、`BUSINESS_REPOSITORY_MODE=memory`、`ALLOW_IN_MEMORY_REPOSITORIES=true`。
- 移动端三个 API client 默认地址都是 `http://127.0.0.1:3000`。
- 虽然 API 启动会执行 `assertApiRuntimeConfig()`，但移动端默认 localhost 仍可能在真机或错误构建里直接失效。

影响：

- 更偏配置安全与部署安全风险。
- 一旦把开发默认值直接带进联调或发布环境，会得到错误的数据承载方式或错误的 API 指向。

证据：

- [.env.example](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/.env.example:14>)
- [.env.example](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/.env.example:17>)
- [.env.example](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/.env.example:20>)
- [.env.example](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/.env.example:26>)
- [apps/api/src/index.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/index.ts:4>)
- [apps/mobile/src/features/auth/authApi.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/auth/authApi.ts:17>)
- [apps/mobile/src/features/company/companyApi.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/company/companyApi.ts:17>)
- [apps/mobile/src/features/sync/syncApi.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/sync/syncApi.ts:5>)

### 5. `Medium`：依赖漏洞库扫描未完成

说明：

- 我没有发现硬编码密钥、明文密码或明文 token 存储。
- 但因为 `pnpm audit` 需要对外发送依赖图，本轮无法在未获用户显式同意的情况下执行。

影响：

- 这意味着“依赖层是否存在公开已知漏洞”这一项目前仍未验证。

## 已确认的正向安全控制

- 密码不是明文保存，使用 `scrypt` + salt，比较时使用 `timingSafeEqual`。
- 会话 token 在 API 端以 SHA-256 hash 存储，不直接保存明文 token。
- 短信验证码在仓储中保存 hash，不保存明文验证码。
- 移动端 token 使用 `expo-secure-store` 保存。
- 权限规则集中在 `packages/shared`，API service 端也有显式校验，不是只靠 UI 隐藏。
- 生产环境存在 runtime guard，能够阻止部分明显不安全的默认配置启动。

证据：

- [apps/api/src/modules/auth/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/repository.ts:118>)
- [apps/api/src/modules/auth/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/repository.ts:124>)
- [apps/api/src/modules/auth/repository.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/auth/repository.ts:114>)
- [apps/mobile/src/features/auth/tokenStore.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/auth/tokenStore.ts:1>)
- [packages/shared/src/permissions/index.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/packages/shared/src/permissions/index.ts:33>)
- [apps/api/src/modules/workers/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/workers/service.ts:97>)
- [apps/api/src/modules/work-logs/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/work-logs/service.ts:105>)

## 当前功能盘点

### 已实现的核心功能

- 账号：
  - 验证码登录
  - 密码登录
  - 注册
  - 忘记密码
  - 重置密码
  - 修改密码
  - 账号状态查看
- 公司协作：
  - 创建公司
  - 查看当前公司上下文
  - 待处理邀请
  - 手机号邀请成员
  - 接受邀请
  - 成员列表
  - 角色切换
  - 成员移除
- 工人管理：
  - 本地新增、编辑、软删除
  - 搜索
  - 按归属过滤
  - 工人详情统计
- 记工：
  - 单人记工
  - 历史补工
  - 编辑
  - 删除
  - 重复日期保护
  - 批量记工面板
- 统计：
  - Dashboard
  - 最近记工
  - 月度汇总
  - 工人详情统计
- 导出：
  - 全量导出
  - 单工人导出
  - 日期范围导出
  - 当前格式为 UTF-8 BOM CSV，可被 Excel 打开
- 备份恢复：
  - 完整本地备份
  - 预览
  - 确认恢复
  - 本地替换，不自动推云
- 同步：
  - 本地 `sync_operations`
  - push / pull
  - 登录后同步
  - 前台同步
  - 手动同步
  - 冲突标记与可见化

主要证据：

- [apps/mobile/src/app/_layout.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/app/_layout.tsx:12>)
- [docs/product-requirements.md](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/docs/product-requirements.md:116>)
- [apps/mobile/src/features/company/screens/CompanyCollaborationScreen.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/company/screens/CompanyCollaborationScreen.tsx:91>)
- [apps/mobile/src/features/work-log/screens/SingleWorkLogScreen.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/work-log/screens/SingleWorkLogScreen.tsx:222>)
- [apps/mobile/src/features/work-log/screens/BatchWorkLogPanel.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/work-log/screens/BatchWorkLogPanel.tsx:24>)
- [apps/mobile/src/features/dashboard/screens/DashboardOverviewScreen.tsx](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/src/features/dashboard/screens/DashboardOverviewScreen.tsx:169>)

### 已实现但边界仍有限的部分

- API 统计、导出、备份仍偏 module shell，不能按“完整云端能力”宣称完成。
- 导出不是 `.xlsx`，而是 CSV。
- 同步冲突当前是“暴露问题”，不是“解决问题”。
- 移动端测试几乎为空，发布可信度不足。

证据：

- [apps/api/src/modules/statistics/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/statistics/service.ts:1>)
- [apps/api/src/modules/exports/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/exports/service.ts:1>)
- [apps/api/src/modules/backups/service.ts](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/api/src/modules/backups/service.ts:1>)
- [apps/mobile/package.json](</D:/databackup/IDLEWORKSPACE/ai_projects/JiGongApp_new/apps/mobile/package.json:13>)

## 总结

这套 app 的现状不是“没做出来”，而是“核心流程已经具备，但发布所需的安全闭环和工程闭环还没补完”。

如果按当前剩余优先级排序，最该继续处理的是：

1. 在真实 PostgreSQL 环境下验证 `AUTH_REPOSITORY_MODE=postgres`、`COMPANY_REPOSITORY_MODE=postgres`、`BUSINESS_REPOSITORY_MODE=postgres` 全链路。
2. 补移动端自动化测试覆盖更真实的仓储与上下文路径，而不只是轻量 helper 测试。
3. 补移动端 release / EAS 构建链路。
4. 在用户明确允许后，再补依赖漏洞扫描。
