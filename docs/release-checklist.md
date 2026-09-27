# 发布检查清单

本文档用于发布前检查。每次发布前必须结合最新回归报告逐项确认，不能只依赖前端入口隐藏或单一开发机验证。

## 1. 文档

- [ ] `docs/product-requirements.md` 已反映当前产品边界。
- [ ] `docs/architecture.md` 已反映实际模块结构。
- [ ] `docs/data-model.md` 已反映当前数据库和同步字段。
- [ ] `docs/permission-matrix.md` 已反映实际权限逻辑。
- [ ] `docs/sync-strategy.md` 已反映实际同步协议。
- [ ] `docs/ux-flows.md` 已反映真实移动端流程。
- [ ] `docs/acceptance-tests.md` 已覆盖本次发布功能。
- [ ] 最新回归报告已创建并归档，例如 `docs/regression-report-2026-05-01.md`。
- [ ] 最新发布就绪报告已创建并归档，例如 `docs/release-readiness-report-2026-05-01.md`。
- [ ] `README.md` 已反映真实实现状态，不再描述为“仅初始化 / 只有模块壳”。

## 2. 回归阻断项

- [x] API auth 仓储具备 `AUTH_REPOSITORY_MODE=postgres` 持久化路径；仍需真实 PostgreSQL 集成验证。
- [x] API company/member/invitation 仓储具备 `COMPANY_REPOSITORY_MODE=postgres` 持久化路径；仍需真实 PostgreSQL 集成验证。
- [x] API worker、work-log、sync 仓储具备 `BUSINESS_REPOSITORY_MODE=postgres` 持久化路径；仍需真实 PostgreSQL 集成验证。
- [x] 移动端 worker 与 work-log 本地 mutation 在同一个事务内写入业务数据和 `sync_operations`。
- [x] 修改密码导致旧 token 失效后，移动端公司协作与同步路径收到 `SESSION_INVALID` 或 `TOKEN_INVALID` 会强制重新登录。
- [x] 同步冲突有明确用户处理路径：保留本地并重试，或明确使用云端版本。
- [ ] 移动端回归测试覆盖 auth 状态、角色可见性、本地 SQLite mutation、同步队列、导出、备份和关键 UX 状态。
- [x] 构建配置已要求真机或生产构建显式设置 `EXPO_PUBLIC_API_BASE_URL`，且 release 构建不得依赖 `http://127.0.0.1:3000`。
- [ ] 导出文案与真实文件格式一致：CSV（Excel 可打开）或真实 `.xlsx`。
- [ ] `.env.example` 或等效发布配置文档已列出 `EXPO_PUBLIC_API_BASE_URL`、`PORT`、`HOST`、验证码开发开关、`DATABASE_URL`、`AUTH_REPOSITORY_MODE`、`COMPANY_REPOSITORY_MODE` 和 `BUSINESS_REPOSITORY_MODE`。
- [ ] `AUTH_REPOSITORY_MODE=postgres` 在连接真实 PostgreSQL 时通过账号注册、登录、改密和旧会话失效验证。
- [ ] `COMPANY_REPOSITORY_MODE=postgres` 在连接真实 PostgreSQL 时通过公司创建、邀请、接受邀请、成员列表、角色变更和成员移除验证。
- [ ] `BUSINESS_REPOSITORY_MODE=postgres` 在连接真实 PostgreSQL 时通过工人 CRUD、记工 CRUD、sync 幂等与冲突验证。
- [x] API `statistics`、`exports`、`backups` 不再是纯状态壳，已具备真实服务接口和自动化测试。
- [ ] 生产环境明确禁止开启 `ALLOW_DEV_VERIFICATION_CODE`。
- [ ] 移动端 release 构建流程已存在并验证，不能只依赖 `expo start` 开发命令。
- [x] work-log batch endpoint、补记原因校验、审计事件和活跃 worker/date 唯一 migration 已在隔离 PGlite PostgreSQL 测试库通过 API/migration 检查。
- [ ] PGlite 测试不代替标准 PostgreSQL server 部署环境验证或生产数据库验证。

## 3. 工程检查

- [ ] `pnpm install` 可成功安装依赖。
- [ ] `pnpm typecheck` 通过。
- [ ] `pnpm lint` 通过。
- [ ] `pnpm test` 通过，且不是关键包全部无测试的空通过。
- [ ] API 构建命令通过。
- [ ] API start 脚本指向构建产物并可启动。
- [ ] 移动端 Expo 启动命令通过。
- [ ] 移动端 iOS/Android release 构建命令或 EAS 构建流程通过。
- [ ] 数据库迁移生成和应用流程通过。
- [x] corepack pnpm db:migrate 已成功应用 0001 与 0002 到隔离 PostgreSQL 测试库。

## 4. 账号与安全

- [ ] 注册、密码登录、短信验证码登录、忘记密码、重置密码、修改密码流程通过。
- [ ] 密码只以安全哈希存储。
- [ ] 短信验证码有过期时间、频控和安全存储。
- [ ] 日志不输出明文密码、验证码、token。
- [ ] 修改密码后旧会话失效。
- [ ] 旧设备在下一次 API 请求、前台恢复或同步时进入重新登录。
- [ ] token 在移动端安全保存。

## 5. 公司与权限

- [ ] `MAIN_BOSS` 可以创建公司。
- [ ] `MAIN_BOSS` 可以邀请 `DEPUTY_BOSS` 和 `TEAM_LEADER`。
- [ ] 被邀请用户登录后可以看到并接受待处理邀请。
- [ ] `MAIN_BOSS` 可以管理成员角色和移除成员。
- [ ] `DEPUTY_BOSS` 不能邀请、改角色、移除成员或执行公司所有者级操作。
- [ ] `TEAM_LEADER` 不能访问成员管理。
- [ ] API 服务端权限校验覆盖所有业务写操作。
- [ ] 前端隐藏入口不是唯一权限控制。

## 6. 工人管理

- [ ] `MAIN_BOSS` 可以创建、编辑、删除和分配工人。
- [ ] `DEPUTY_BOSS` 可以查看所有工人并执行允许的业务操作。
- [ ] `TEAM_LEADER` 只能查看自己归属的工人。
- [ ] `TEAM_LEADER` 可以创建自己归属下的工人。
- [ ] `TEAM_LEADER` 不能删除工人。
- [ ] `TEAM_LEADER` 不能改变工人归属。
- [ ] 搜索、按队长过滤、查看未分配工人流程通过。
- [ ] 删除工人需要确认。
- [ ] 已同步工人删除使用软删除。
- [ ] 工人 mutation 会创建同步操作。

## 7. 记工

- [ ] 单人记工通过。
- [ ] 批量记工通过。
- [x] 单人多日、多人单日、多人多日的 shared/API/service 用例通过。
- [x] 批量重复项不覆盖并返回明确跳过结果；逐条失败带工人、日期及原因。
- [x] 记工审计含操作人、时间、目标、前后值、操作类型和原因。
- [ ] 历史补工通过。
- [ ] 编辑记工通过。
- [ ] 删除记工通过并需要确认。
- [ ] 重复 worker/date 行为明确，不静默重复创建。
- [ ] `TEAM_LEADER` 只能给自己归属工人记工。
- [ ] 记工 mutation 会创建同步操作。
- [ ] 未引入项目、工资或薪资结算逻辑。

## 8. 统计

- [ ] Dashboard 今日已记工人数正确。
- [ ] Dashboard 今日总工日正确。
- [ ] Dashboard 今日有备注记录数正确。
- [ ] 最近记录展示正确。
- [ ] 工人详情总工日、记录数、最近工作日正确。
- [ ] 工人详情日期范围筛选为闭区间。
- [ ] 月度汇总切换月份正确。
- [ ] 月度汇总每个可见工人的总工日和记录数正确。
- [ ] `TEAM_LEADER` 统计只包含自己归属工人。
- [ ] 空状态、加载状态、错误状态可用。

## 9. 导出

- [ ] 单工人导出通过。
- [ ] 有权限角色的全部工人导出通过。
- [ ] 日期范围导出通过。
- [ ] 未授权导出被阻止。
- [ ] 导出不包含未授权工人。
- [ ] 导出字段符合文档格式。
- [ ] 生成文件名包含日期范围。
- [ ] 导出不包含薪资计算。

## 10. 备份与恢复

- [ ] `MAIN_BOSS` 可以导出完整备份。
- [ ] `TEAM_LEADER` 不能导出完整备份。
- [ ] 恢复会校验文件结构。
- [ ] 恢复会展示预览或至少展示明确影响说明。
- [ ] 恢复需要明确确认。
- [ ] 恢复行为明确说明覆盖或合并策略。
- [ ] 恢复不会静默擦除云端数据。
- [ ] 备份文件包含版本元数据。

## 11. 离线与同步

- [ ] 离线创建工人通过。
- [ ] 离线创建记工通过。
- [ ] 本地新增、编辑、删除会创建待同步操作。
- [ ] 登录后同步通过。
- [ ] 本地 mutation 后同步触发通过。
- [ ] 前台恢复同步通过。
- [ ] 手动同步通过。
- [ ] 失败同步状态可见。
- [ ] 同步冲突进入 `CONFLICT`，不会静默覆盖。
- [x] 冲突处理 UI 支持保留本地并重试、使用云端版本。
- [ ] 同步 pull 尊重角色可见性。
- [ ] 同步 push 执行 API 权限校验。
- [ ] 软删除能在设备间传播。
- [ ] 备份恢复后的同步影响已记录并可解释。

## 12. 移动端体验

- [ ] 常用操作适配手机屏幕。
- [ ] 手机键盘不会遮挡账号、工人、记工、导出和备份表单的当前输入区域。
- [ ] 密码输入有显示/隐藏切换。
- [ ] 登录、登出、修改密码后账号状态刷新及时。
- [ ] 验证码发送、公司协作、邀请、成员管理、工人保存和删除都有明确成功或失败反馈。
- [ ] Worker list、worker detail、work-log form、member management 有加载、空、错误状态。
- [ ] 弱网和离线状态有明确提示。
- [ ] 待同步、失败、冲突状态可见。
- [ ] 危险操作有确认。
- [ ] 权限不足有明确反馈。
- [ ] iOS/Android 真机或模拟器完成键盘避让、滚动和焦点恢复手工验证。

## 13. 不得误发布的范围

- [ ] 未加入多公司切换。
- [ ] 未加入项目维度管理。
- [ ] 未加入自动工资结算规则引擎。
- [ ] 未加入完整 Web 管理后台。
- [ ] 未加入支付或会员系统。
- [ ] 未加入复杂审批流程。
