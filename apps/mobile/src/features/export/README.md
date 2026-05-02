# Export Feature

Excel 导出的移动端功能边界。

当前实现生成 Excel 可直接打开的 UTF-8 BOM CSV 内容：

- 支持全部工人导出，当前仅 `MAIN_BOSS` 允许。
- 支持单个工人导出，当前复用 `canExportWorkerData` 权限。
- 支持开始日期、结束日期包含式过滤。
- 导出内容只来自当前角色可见的本地工人和记工记录。
- 文件名包含导出范围和日期范围。

当前未引入 `.xlsx` 生成依赖和本地文件系统写入依赖；屏幕会生成文件名、CSV 内容并调用 React Native `Share` 分享文本内容。
