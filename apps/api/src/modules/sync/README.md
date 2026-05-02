# Sync Module

云同步、幂等推送、增量拉取和冲突识别 API 模块。

- `GET /api/sync`：模块状态。
- `POST /api/sync/push`：处理移动端本地 mutation 队列，按 `clientMutationId` 幂等，按 `baseServerVersion` 检测冲突。
- `GET /api/sync/pull?companyId=...&since=...`：按当前成员权限返回可见 worker/work-log 记录，包含软删除记录。

服务端同步接口必须继续执行公司成员身份、角色权限和 worker 归属校验。移动端隐藏入口不能作为权限边界。
