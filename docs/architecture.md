# 技术架构

本文档定义记工平台的 monorepo 结构、模块边界和跨端约定。当前仓库处于初始化阶段，本文是后续实现的工程基线。

## 总体结构

```txt
apps/
  mobile/        Expo React Native 移动端
  api/           Node.js TypeScript API
packages/
  shared/        共享枚举、Zod schemas、DTO、权限辅助和纯业务工具
  config/        共享 TypeScript、lint 和工具配置
docs/            产品、架构、数据、权限、同步、验收和发布文档
.agents/skills/  项目专用 Codex 技能
```

## 技术栈

| 层级 | 技术 |
| --- | --- |
| Mobile | Expo、React Native、TypeScript、Expo Router、SQLite、Drizzle ORM |
| API | Node.js、TypeScript、Fastify 或 NestJS、PostgreSQL、JWT/session token |
| Shared | TypeScript、Zod、纯函数权限规则、日期和工日计算工具 |
| Tooling | pnpm workspace、统一 typecheck/lint/test 脚本 |

当前 API 壳使用 Fastify。若后续切换 NestJS，必须先更新本文档和包结构说明。

## 包职责

### `packages/shared`

只能包含平台无关代码：

- `Role`、`WorkUnit`、`SyncStatus`、`InvitationStatus` 等稳定枚举。
- 请求和响应 DTO 的 Zod schema。
- 权限判定辅助函数。
- 日期、月份、工日计算等纯函数。

不得导入 React Native、Expo、Fastify、NestJS、数据库客户端或 Node 专用运行时代码。

### `apps/mobile`

移动端负责本地优先体验：

- `src/app`：Expo Router 路由文件，只负责页面组合。
- `src/features`：按业务域组织 hooks、service、view model 和组件。
- `src/db`：SQLite、Drizzle schema、本地 repository、迁移。
- `src/api`：API client 边界，屏幕不得直接调用。
- `src/shared`：移动端 UI、hooks、工具。

屏幕文件不得直接查询数据库或直接请求 API，必须通过 feature 层和 repository/service。

### `apps/api`

API 负责账号、公司、权限、云同步和服务端业务校验：

- controller：请求校验、身份上下文提取、调用 service、返回响应。
- service：业务规则、权限校验、同步冲突规则。
- repository/ORM：数据库访问。
- permission guard/helper：集中校验当前用户、公司、角色和资源归属。

服务端不得相信移动端传入的角色或权限结果。

当前 API 已为 auth、company/member/invitation、worker/work-log/sync 提供可选 PostgreSQL repository，分别通过 `AUTH_REPOSITORY_MODE=postgres`、`COMPANY_REPOSITORY_MODE=postgres` 和 `BUSINESS_REPOSITORY_MODE=postgres` 启用。`statistics`、`exports`、`backups` 已补成真实服务路径，但仍需真实 PostgreSQL 集成验证与发布链路验证。

## API 模块

必须按领域拆分：

- `auth`
- `users`
- `companies`
- `invitations`
- `members`
- `permissions`
- `workers`
- `work-logs`
- `statistics`
- `exports`
- `backups`
- `sync`

新增模块前必须确认不属于以上领域，且不引入未支持产品边界。

## 数据流

### 本地优先写入

1. 移动端校验表单。
2. 调用 feature service。
3. 写入本地 SQLite。
4. 创建 `SyncOperation`。
5. UI 展示 `PENDING` 或 `FAILED` 等同步状态。
6. 联网后推送到 API。

### 服务端写入

1. API 解析身份上下文。
2. 使用共享 schema 校验请求。
3. service 执行业务规则和权限校验。
4. repository 写入 PostgreSQL。
5. 返回服务端版本号或更新时间。

### 增量同步

1. 移动端提交本地待同步操作。
2. API 按 client mutation id 做幂等处理。
3. API 返回成功、失败或冲突。
4. 移动端按结果更新本地同步状态。
5. 移动端按时间戳或版本拉取服务端变更。

## 共享约定

- 所有角色值必须使用 `MAIN_BOSS`、`DEPUTY_BOSS`、`TEAM_LEADER`。
- 所有工作单位必须使用 `HALF_DAY`、`FULL_DAY`、`OVERTIME_HALF_DAY`。
- 所有同步状态必须使用 `LOCAL_ONLY`、`PENDING`、`SYNCED`、`FAILED`、`CONFLICT`。
- 云同步业务实体优先使用软删除字段 `deletedAt`。
- 文档中声明的产品边界高于临时代码便利性。

## 不支持能力

架构不得为以下能力提前引入复杂抽象，除非后续明确变更产品边界：

- 多公司切换。
- 项目维度管理。
- 自动工资结算规则引擎。
- 完整 Web 管理后台。
- 支付或会员系统。
- 复杂审批流程。
