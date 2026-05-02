# Backup Feature

完整备份与恢复的移动端功能边界。

当前实现：

- 仅 `MAIN_BOSS` 可导出和恢复完整本地备份，权限复用 `packages/shared` 的 `canPerformFullBackupRestore`。
- 导出格式为 `worklog-local-backup` JSON，包含版本号、公司快照、成员快照、本地工人、记工、同步冲突、同步队列快照和备份元数据。
- 备份不包含密码、短信验证码、访问令牌或安全存储密钥。
- 恢复前必须粘贴 JSON、校验结构、查看预览并二次确认。
- 恢复策略为 `LOCAL_REPLACE_NO_CLOUD_PUSH`：替换当前公司的本地工人/记工/冲突/备份元数据，清空活跃同步队列，不写云端，不创建新的同步操作。
- 备份中的 `PENDING` / `FAILED` 本地业务记录恢复为 `LOCAL_ONLY`；`SYNCED` 和 `CONFLICT` 状态保留。

当前未接入原生文件选择器或文件系统写入依赖，页面通过系统分享导出 JSON 内容，并通过文本粘贴导入 JSON。
