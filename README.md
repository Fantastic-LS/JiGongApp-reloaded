# 记工平台 Worklog Platform

这是一个面向施工班组、小型劳务团队、老板、副老板和组长的移动优先记工管理平台。

当前仓库包含账号、公司协作、工人、单条与批量记工、记工审计、冲突处理、统计、导出、备份和同步实现。它仍未达到生产发布标准：SQL migrations 与 API PostgreSQL repositories 已在隔离的 PGlite 测试环境验证，但标准 PostgreSQL 部署环境、真实设备与 EAS release 构建仍待联调。移动端有 service/unit tests，真实 SQLite 设备流程仍需验收。后续功能遵守根目录 agents.md 的产品边界、权限、本地优先同步和数据安全规则。

## 目录结构

```txt
apps/
  mobile/        Expo React Native 移动端
  api/           Node.js TypeScript API
packages/
  shared/        共享领域枚举、校验 schema、权限辅助边界
  config/        共享 TypeScript / lint / 工具配置
docs/            产品、架构、数据模型、权限、同步和验收文档
.agents/skills/  Codex 项目技能
```

## 环境准备

如果本机没有 `pnpm` 命令，先启用 Corepack：

```bash
corepack enable
```

```bash
pnpm install
```

复制 `.env.example` 并按本机环境配置。真机调试时，`EXPO_PUBLIC_API_BASE_URL` 不能使用 `127.0.0.1`，应改为局域网 IP 或真实 API 域名。

关键环境变量：

- `PORT` / `HOST`：API 监听地址。
- `DATABASE_URL`：PostgreSQL 连接串。启用 PostgreSQL repository 时必填。
- `AUTH_REPOSITORY_MODE`：`memory` 或 `postgres`。账号仓储可切换到 PostgreSQL。
- `COMPANY_REPOSITORY_MODE`：`memory` 或 `postgres`。公司、成员和邀请仓储可切换到 PostgreSQL。
- `BUSINESS_REPOSITORY_MODE`：`memory` 或 `postgres`。工人、记工和 sync 幂等审计仓储可切换到 PostgreSQL。
- `ALLOW_DEV_VERIFICATION_CODE`：开发调试验证码回显开关，生产必须为 `false`。
- `ALLOW_IN_MEMORY_REPOSITORIES`：仅开发或演示环境可为 `true`。生产不得使用内存仓储承载真实数据。
- `EXPO_PUBLIC_API_BASE_URL`：移动端访问 API 的地址。

## 运行移动端

```bash
pnpm dev:mobile
```

移动端使用 Expo + React Native + TypeScript。当前已有首版功能页面，并已补 `app.config.ts`、`eas.json` 和 `eas build` 脚本作为发布链基础；但这套发布链仍未在真实 EAS / 真机环境验证，发布前必须补齐 iOS/Android 构建验证。

移动端 release 构建前提：

- `EXPO_PUBLIC_API_BASE_URL` 必须显式配置。
- release 构建禁止使用 `localhost` 或 `127.0.0.1`。
- 当前默认包名采用保守占位值 `org.worklog.mobile`，正式发布前应按真实组织标识确认。

常用构建命令：

```bash
pnpm --filter @worklog/mobile build:preview:android
pnpm --filter @worklog/mobile build:preview:ios
pnpm --filter @worklog/mobile build:production:android
pnpm --filter @worklog/mobile build:production:ios
```

## 运行 API

```bash
corepack pnpm dev:api
```

## PostgreSQL migrations

配置 DATABASE_URL 指向隔离的开发/测试数据库后运行 corepack pnpm db:migrate。migration 按文件名顺序执行并写入 worklog_schema_migrations。不要把该命令指向生产数据库，先在本地或 CI 的隔离数据库验证。

- 0001_initial_schema.sql 建立现有账号、公司、工人、记工、sync 等初始 schema。
- 0002_work_log_audit.sql 增加记工审计表与未删除记录的 worker/date 唯一索引。

API 使用 Node.js + TypeScript + Fastify。默认监听 `0.0.0.0:3000`，可以通过环境变量覆盖：

```bash
PORT=4000 HOST=127.0.0.1 corepack pnpm --filter @worklog/api dev
```

健康检查：

```bash
curl http://127.0.0.1:3000/health
```

当前 API 已建立模块和首版业务端点：

- `GET /api/auth`
- `GET /api/users`
- `GET /api/companies`
- `GET /api/invitations`
- `GET /api/members`
- `GET /api/permissions`
- `GET /api/workers`
- `GET /api/work-logs`
- `POST /api/work-logs/batch`
- `GET /api/work-logs/audit`
- `GET /api/statistics`
- `GET /api/exports`
- `GET /api/backups`
- `GET /api/sync`

当前 API 对账号、公司协作、工人、记工、统计、导出、备份和 sync 提供业务接口与服务端权限校验。账号、公司协作、工人、记工、审计事件和 sync 幂等结果均有 PostgreSQL repository；本轮在隔离的 PGlite PostgreSQL 测试库执行 SQL migrations、API repository tests，并以两个独立 API 进程验证数据持久化。PGlite 测试不替代标准 PostgreSQL server 部署验证；Android/iOS 真机和 EAS release build 仍未完成。

## 校验命令

```bash
pnpm typecheck
pnpm lint
pnpm test
```

这些脚本已在工作区准备好。首次执行前需要先安装依赖。
