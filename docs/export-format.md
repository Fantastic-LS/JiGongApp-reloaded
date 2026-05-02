# 导出格式

本文档定义首版 Excel 导出内容。当前移动端生成 Excel 可打开的 UTF-8 BOM CSV，后续如接入 `.xlsx` 依赖，应保持字段语义不变。

## 文件名

文件名格式：

```text
worklog_export_<scope>_<startDate|from-start>_<endDate|to-end>.csv
```

- 全部工人导出：`scope = all_workers`
- 单个工人导出：`scope = worker_<workerId>`
- 开始日期为空：`from-start`
- 结束日期为空：`to-end`

## 日期范围

- `startDate` 和 `endDate` 使用 `YYYY-MM-DD`。
- 日期范围为包含式过滤：`work_date >= startDate` 且 `work_date <= endDate`。
- 任一边界留空时，不限制该方向。

## CSV 字段

| 列名 | 说明 |
| --- | --- |
| 工人姓名 | `workers.name` |
| 工人手机号 | `workers.phone`，为空时导出空字符串 |
| 归属组长 | `workers.owner_member_id` 对应成员手机号；未分配导出“未分配” |
| 记工日期 | `work_logs.work_date` |
| 工种 | `HALF_DAY`、`FULL_DAY`、`OVERTIME_HALF_DAY` 的展示名 |
| 工日数 | shared `getWorkUnitValue` 的数值 |
| 备注 | `work_logs.remark` |
| 记录人 | `work_logs.created_by` 对应成员手机号；找不到成员时导出原始用户 ID |
| 创建时间 | `work_logs.created_at` |
| 更新时间 | `work_logs.updated_at` |

## 权限

- 当前 `MAIN_BOSS` 可以导出全部工人数据。
- 当前单工人导出复用 `canExportWorkerData`，只导出当前角色有权导出的目标工人。
- `TEAM_LEADER` 不能导出全部工人数据。
- 导出服务会再次按当前角色可见工人与可见记工过滤，不能只依赖 UI 隐藏。

## 不包含内容

- 不包含工资、单价、应付金额或自动结算结果。
- 不包含项目维度。
- 不包含审批状态。
