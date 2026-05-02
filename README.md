# 记工平台 Worklog Platform

这是一个面向施工班组、小型劳务团队、老板、副老板和组长的移动优先记工管理平台。

当前仓库已包含账号、公司协作、工人、记工、统计、导出、备份和同步的首版实现路径，但仍未达到生产发布状态。主要限制是部分 API 业务 repository 仍为内存或占位实现，移动端 release 构建和自动化测试也需要补齐。后续功能应遵守根目录 `agents.md` 中的产品边界、权限规则、本地优先同步规则和数据安全规则。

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
- `ALLOW_DEV_VERIFICATION_CODE`：开发调试验证码回显开关，生产必须为 `false`。
- `ALLOW_IN_MEMORY_REPOSITORIES`：仅开发或演示环境可为 `true`。生产不得使用内存仓储承载真实数据。
- `EXPO_PUBLIC_API_BASE_URL`：移动端访问 API 的地址。

## 运行移动端

```bash
pnpm dev:mobile
```

移动端使用 Expo + React Native + TypeScript。当前已有首版功能页面，但 release/EAS 构建配置仍未完成，发布前必须补齐 iOS/Android 构建流程和真机验证。

## 运行 API

```bash
corepack pnpm dev:api
```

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
- `GET /api/statistics`
- `GET /api/exports`
- `GET /api/backups`
- `GET /api/sync`

部分接口已实现真实业务逻辑和权限校验。账号与公司协作仓储已支持 PostgreSQL 模式；工人、记工、同步、导出和备份相关 API 仓储仍为内存或占位实现。生产发布前必须继续迁移剩余 repository，并执行真实数据库迁移和集成测试。

## 校验命令

```bash
pnpm typecheck
pnpm lint
pnpm test
```

这些脚本已在工作区准备好。首次执行前需要先安装依赖。
