# Dashboard Feature

首页汇总与业务概览的移动端功能边界。

当前实现读取移动端本地 SQLite 数据，并通过 `workLogService` 复用工人与记工的角色可见性规则：

- `MAIN_BOSS` 和 `DEPUTY_BOSS` 查看全公司可见工人与记工汇总。
- `TEAM_LEADER` 只查看 `ownerMemberId` 等于当前成员 ID 的工人与记工汇总。
- 今日统计使用本地业务日期 `YYYY-MM-DD`。
- 今日总工日复用 `packages/shared` 的 `summarizeWorkUnits`，不引入工资或项目维度。
- 最近记工只展示当前角色有权查看的记录，并保留本地同步状态展示。
- 页面获得焦点时重新读取本地数据，确保从单人或批量记工返回后统计立即刷新。

路由文件只挂载 `DashboardOverviewScreen`；统计计算位于 `dashboardService`。
