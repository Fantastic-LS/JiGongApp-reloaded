# API Modules

API 模块按领域拆分为：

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

每个业务模块保持统一结构：

- `definition.ts`：模块名称、路径、说明和当前状态。
- `repository.ts`：数据库访问边界。当前只返回模块壳状态，后续真实查询必须放在这里。
- `service.ts`：业务规则边界。后续权限、同步冲突和业务校验放在这里。
- `controller.ts`：薄 controller，只处理请求和响应。
- `routes.ts`：Fastify 路由注册。
- `index.ts`：模块导出。

当前仅实现模块状态接口 `GET /api/<module>`，用于验证模块 wiring；未实现真实业务逻辑。
