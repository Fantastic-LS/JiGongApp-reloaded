# 权限矩阵

本文档定义首版角色权限。权限必须在 `packages/shared` 形成可复用规则，并在 `apps/api` 服务端强制校验；移动端只能作为体验层隐藏或禁用入口，不能作为唯一权限来源。

## 角色

| 角色 | 说明 |
| --- | --- |
| `MAIN_BOSS` | 公司主老板，拥有公司级和数据级管理权限。 |
| `DEPUTY_BOSS` | 副老板，负责日常业务管理，不拥有成员和公司所有者级管理权限。 |
| `TEAM_LEADER` | 组长，只能管理自己归属范围内的工人与记工。 |

## 权限矩阵

| 能力 | `MAIN_BOSS` | `DEPUTY_BOSS` | `TEAM_LEADER` |
| --- | --- | --- | --- |
| 创建公司 | 允许 | 禁止 | 禁止 |
| 查看公司信息 | 允许 | 允许 | 允许 |
| 邀请成员 | 允许 | 禁止 | 禁止 |
| 接受邀请 | 允许 | 允许 | 允许 |
| 修改成员角色 | 允许 | 禁止 | 禁止 |
| 移除成员 | 允许 | 禁止 | 禁止 |
| 查看全部工人 | 允许 | 允许 | 禁止 |
| 查看归属工人 | 允许 | 允许 | 允许 |
| 创建工人 | 允许 | 允许 | 允许，仅归属自己 |
| 编辑全部工人 | 允许 | 允许 | 禁止 |
| 编辑归属工人 | 允许 | 允许 | 允许 |
| 删除工人 | 允许 | 禁止，除非后续业务规则明确允许 | 禁止 |
| 分配工人给组长 | 允许 | 禁止，除非后续业务规则明确允许 | 禁止 |
| 查看全部记工 | 允许 | 允许 | 禁止 |
| 查看归属工人记工 | 允许 | 允许 | 允许 |
| 创建全部工人记工 | 允许 | 允许 | 禁止 |
| 创建归属工人记工 | 允许 | 允许 | 允许 |
| 编辑全部记工 | 允许 | 允许 | 禁止 |
| 编辑归属工人记工 | 允许 | 允许 | 允许 |
| 删除记工 | 允许 | 允许，当业务规则允许 | 禁止，除非后续明确允许 |
| 查看 dashboard 全公司汇总 | 允许 | 允许 | 禁止 |
| 查看个人归属范围汇总 | 允许 | 允许 | 允许 |
| 查看工人详情统计 | 允许，全部工人 | 允许，全部工人 | 允许，仅归属工人 |
| 查看月度汇总 | 允许，全部数据 | 允许，全部数据 | 允许，仅归属范围 |
| Excel 导出全部数据 | 允许 | 允许，仅权限配置明确开启时 | 禁止 |
| Excel 导出归属范围 | 允许 | 允许 | 允许，若后续明确开放 |
| 完整备份 | 允许 | 禁止 | 禁止 |
| 完整恢复 | 允许 | 禁止 | 禁止 |
| 手动同步 | 允许 | 允许 | 允许 |
| 处理同步冲突 | 允许，全部数据 | 允许，全部业务数据 | 允许，仅归属范围 |

## 服务端校验输入

每次访问业务资源时，API 至少需要校验：

- 当前 `userId`。
- 当前 `companyId`。
- 当前 `CompanyMember.role`。
- 目标资源的 `companyId`。
- 当角色为 `TEAM_LEADER` 时，目标 `workerId` 是否存在有效 `WorkerAssignment`。
- 目标资源是否已软删除。

## 移动端表现

- 不可用操作应隐藏或禁用，并给出清晰说明。
- 禁用状态不得替代服务端权限校验。
- 离线状态下也应使用本地缓存成员角色和工人归属做预校验。
- 离线预校验通过不代表服务端最终通过；同步时若服务端拒绝，需标记失败并展示原因。

## 权限拒绝规则

- 禁止跨公司访问资源。
- 禁止组长查看、编辑、导出其他组长工人和记工。
- 禁止副老板邀请成员、修改角色、移除成员和执行完整恢复。
- 禁止任何角色通过手工构造请求绕过权限。

## 当前实现落点

- 公司创建：`POST /api/companies` 需要登录；仅允许当前账号没有有效公司成员身份时创建，创建后自动成为 `MAIN_BOSS`。
- 当前公司上下文：`GET /api/companies/current` 返回当前单公司上下文；首版不返回多公司列表，也不支持切换。
- 成员邀请：`POST /api/invitations` 需要有效公司成员身份，且 API 使用 `canInviteMemberRole` 强制只有 `MAIN_BOSS` 可邀请。
- 邀请目标角色：只允许 `DEPUTY_BOSS` 和 `TEAM_LEADER`，禁止邀请或设置新的 `MAIN_BOSS`。
- 待处理邀请：`GET /api/invitations/pending` 按当前登录手机号返回未过期的 `PENDING` 邀请。
- 接受邀请：`POST /api/invitations/:invitationId/accept` 校验手机号匹配、邀请未过期、状态仍为 `PENDING`，且当前用户没有其他有效公司成员身份。
- 成员列表：`GET /api/members/list?companyId=...` 要求当前用户是该公司有效成员。
- 角色管理：`PATCH /api/members/:memberId/role` 只允许 `MAIN_BOSS` 修改非 `MAIN_BOSS` 成员角色，目标角色只能是 `DEPUTY_BOSS` 或 `TEAM_LEADER`。
- 成员移除：`DELETE /api/members/:memberId` 只允许 `MAIN_BOSS` 移除非 `MAIN_BOSS`、非自己的成员，使用成员 `removedAt` 软移除。
- 当前权限能力：`GET /api/permissions/current?companyId=...` 返回当前成员角色和 shared `getRoleCapabilities` 计算出的能力集。
- 移动端表现：公司协作页会按能力隐藏或禁用邀请、角色变更、成员移除入口；该隐藏不是最终权限来源，API 会重复校验。

## 当前实现：工人权限落点

- 共享层新增 `canCreateWorker` 和 `canChangeWorkerOwner`，移动端和 API 均复用 `packages/shared` 权限 helper。
- `GET /api/workers/list` 按当前成员角色过滤：老板和副老板可见全部，组长仅可见 `ownerMemberId` 等于自身成员 ID 的工人。
- `POST /api/workers` 中，组长创建工人会强制归属自己；副老板不能指定归属；主老板可创建未分配或分配给组长。
- `PATCH /api/workers/:workerId` 中，基础编辑需要 `canEditWorker`；归属变更额外要求 `canAssignWorker`，当前只有 `MAIN_BOSS` 允许。
- `DELETE /api/workers/:workerId` 当前只允许 `MAIN_BOSS`，并执行软删除。
- 移动端 UI 隐藏或禁用越权入口，但所有本地服务调用仍重复执行共享权限校验；同步到 API 时仍需服务端再次校验。
- 工人详情读取前会校验工人属于当前公司，且当前角色可见该工人；`TEAM_LEADER` 不能查看其他组长或未分配工人的详情统计。
- 工人详情导出入口复用 shared `canExportWorkerData`，当前仅允许具备全量导出权限且可查看该工人的角色进入导出路由。

## 当前实现：记工权限落点

- 共享层新增 `canDeleteWorkLog`；创建和编辑继续复用 `canCreateWorkLog`、`canEditWorkLog`。
- `MAIN_BOSS` 可为全部工人新增、编辑、删除记工。
- `DEPUTY_BOSS` 可为全部工人新增、编辑、删除记工，但仍不能做成员或公司所有者级管理。
- `TEAM_LEADER` 只能为 `ownerMemberId` 等于自身成员 ID 的工人新增和编辑记工。
- `TEAM_LEADER` 当前不能删除记工；移动端不展示删除入口，API 仍会返回 403。
- API 和移动端服务层都会检查工人是否属于当前公司、是否已软删除、当前角色是否可见该工人。

## 当前实现：Dashboard 权限落点

- 移动端 Dashboard 通过 `workLogService.listVisibleWorkers` 与 `workLogService.listWorkLogs` 读取数据，复用现有 `canViewWorker` 可见性规则。
- `MAIN_BOSS` 和 `DEPUTY_BOSS` 的今日统计与最近记工基于全公司可见工人与记工。
- `TEAM_LEADER` 的今日统计与最近记工仅包含 `ownerMemberId` 等于当前成员 ID 的工人数据。
- Dashboard 只做本地只读统计，不新增比工人列表或记工列表更宽的权限入口。

## 当前实现：月度汇总权限落点

- 移动端月度汇总通过 `workLogService.listVisibleWorkers` 与 `workLogService.listWorkLogs` 读取数据，复用现有 `canViewWorker` 可见性规则。
- `MAIN_BOSS` 和 `DEPUTY_BOSS` 的月度汇总包含全公司可见工人与记工。
- `TEAM_LEADER` 的月度汇总仅包含 `ownerMemberId` 等于当前成员 ID 的工人和对应记工。
- 月度汇总是本地只读统计，不提供比工人列表、记工列表或导出更宽的权限。

## 当前实现：导出权限落点

- 移动端导出服务通过 `workLogService.listVisibleWorkers` 与 `workLogService.listWorkLogs` 读取数据，复用现有 `canViewWorker` 可见性规则。
- 全部工人导出要求 shared `canExportAllData`，当前仅 `MAIN_BOSS` 允许。
- 单个工人导出要求 shared `canExportWorkerData`，当前必须同时具备导出权限并可查看该工人。
- `TEAM_LEADER` 不能导出全部工人数据；即使手工切换 UI 状态，导出服务仍会拒绝。
- 导出不会包含当前角色不可见工人或不可见记工。

## 当前实现：备份与恢复权限落点

- 完整本地备份和恢复要求 shared `canPerformFullBackupRestore`，当前仅 `MAIN_BOSS` 返回 true。
- 移动端 `backup` 页面会对非授权角色显示无权操作状态；服务层在导出和恢复前仍会再次校验角色。
- `TEAM_LEADER` 不能导出完整本地备份，不能恢复完整本地备份，也不能通过粘贴备份 JSON 绕过服务层权限。
- `DEPUTY_BOSS` 当前不具备完整备份与恢复权限，避免副老板误替换主公司本地业务库。
- 恢复前还会校验备份公司 ID 必须等于当前公司 ID；权限通过但公司不匹配时仍然阻止恢复。
- 备份恢复属于本地数据安全操作，不开放 API 端云覆盖能力；后续如新增云端恢复必须重新定义服务端权限和冲突处理策略。

## 暂不支持

- 多公司切换权限模型。
- 项目维度权限。
- 工资结算权限。
- 审批流权限。
- 会员或付费等级权限。

## 当前实现：批量记工与审计权限

- 批量中的每个工人都在移动端业务 service 与 API service 单独执行 canCreateWorkLog 校验；TEAM_LEADER 不能通过手动构造 workerIds 越权。
- MAIN_BOSS 与 DEPUTY_BOSS 可以为全公司可见工人批量记工；TEAM_LEADER 只能为自己归属的工人批量记工。
- 记工审计列表复用工人可见范围。主老板和副老板看到全公司事件，组长只看到自己名下工人的事件；API GET /api/work-logs/audit 与移动端本地审计 service 都执行该过滤。
- 审计查看不包含额外的公司成员管理能力；副老板仍不能邀请、改角色或移除成员。
