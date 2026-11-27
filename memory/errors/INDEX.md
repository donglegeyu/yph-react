# Errors Index

> 错误复盘与预防（框架无关）

| Error | Scene | File |
|-------|-------|------|
| 数组越界 | 数组索引超出范围导致 TypeError | [array-out-of-bounds.md](./array-out-of-bounds.md) |
| 数据库菜单配置 | nav_menu level/icon 字段配置错误 | [database-menu-config-errors.md](./database-menu-config-errors.md) |
| TypeScript 类型 | 类型推断失败、undefined/null 处理 | [typescript-errors.md](./typescript-errors.md) |
| G2 图表样式配置 | axis label 颜色显示浅，labelOpacity 默认透明度坑 | [g2-chart-style-config.md](./g2-chart-style-config.md) |
| Vite 依赖缓存 | 升级组件库后项目未生效，需清理 .vite/deps 缓存 | [vite-deps-cache.md](./vite-deps-cache.md) |
| Git 冲突未告知 | merge/stash pop 遇冲突必须先告知用户，不可自行决定 | [git-conflict-notify.md](./git-conflict-notify.md) |
| portal 样式丢失 | Drawer/Modal 内 antd 组件样式异常，ConfigProvider theme 链断裂 | [portal-configprovider-theme.md](./portal-configprovider-theme.md) |
| Flyway 与 MySQL 5.7 不兼容 | 服务器 MySQL 5.7 跑不动 Flyway 9.x，必须降级到 7.15.0 | [flyway-mysql57-incompatible.md](./flyway-mysql57-incompatible.md) |
| Flyway 版本号冲突 | db/migration 下出现重复版本号，后端启动失败 | [flyway-version-conflict.md](./flyway-version-conflict.md) |
| antd 原生组件混用 | 公司组件 API 与 antd 兼容、混用不报错；已加 ESLint 强制规则拦截 | [antd-company-ui-mixed-use.md](./antd-company-ui-mixed-use.md) |
| 表单页/详情页范围误伤 | 共用配置 UI 删功能必须用 isForm 区分，不能连带删除另一方的功能 | [form-detail-page-scope.md](./form-detail-page-scope.md) |
| type:'item' 仍进筛选区 | SmartListTemplate 的 item 字段必须显式 hideInFilter:true，否则筛选区出现裸标签无控件 | [smartlist-item-type-still-in-filter.md](./smartlist-item-type-still-in-filter.md) |
| Lombok 构建随机跳类 | approval-server 本机 mvn 构建时 Lombok 跳过第一个用注解的类且错误随修复转移；已彻底去 Lombok | [lombok-skip-class-on-build.md](./lombok-skip-class-on-build.md) |
| Flyway 建表 collation 不一致 | 新建表未显式 COLLATE 用了 MySQL8 默认值，跨表 join 报 Illegal mix of collations | [flyway-table-collation-mismatch.md](./flyway-table-collation-mismatch.md) |
| 菜单图标空白 | nav_menu.icon 名不在 MENU_ICON_MAP 映射表，sprite 无对应 symbol；已收敛为共享 menuIconMap.ts | [menu-icon-blank.md](./menu-icon-blank.md) |
| 模板按钮位置 3 次返工 | StatisticsListPage/TreeTableTemplate 新增按钮槽位 skill 指引与 demo 相反；已修 skill（头部速查表）+ llms*.txt；正确答案：新增 → toolbarRightExtra（列设置图标左侧） | [template-toolbar-button-position.md](./template-toolbar-button-position.md) |
| Flyway 建表双主键 1068 | 内联 `id ... PRIMARY KEY` 与表级 `PRIMARY KEY (id)` 不能同时存在；修复=改脚本+删 success=0 记录+重建镜像 | [flyway-dual-primary-key.md](./flyway-dual-primary-key.md) |
| 新建 Mapper 漏 @Mapper | 启动类已加 @MapperScan 全局扫描（2026-11-19），新建 Mapper 无需再标 @Mapper；历史坑参考 | [mapper-missing-annotation.md](./mapper-missing-annotation.md) |
| SQL 三值逻辑 NOT 坑 | `NOT (col = x)` 对 NULL 行求值 UNKNOWN，会误杀未归属数据；必须写 `col IS NULL OR col != x` 空值安全否定 | [sql-null-logic-not-trap.md](./sql-null-logic-not-trap.md) |
| 审批角色节点孤儿任务 | Flowable IDM 关闭后 ROLE_* 节点任务无 assignee/候选人，todo 不可见；API 驱动需 `perms:["*"]` JWT 以指定审批人身份通过 | [approval-role-node-orphan-task.md](./approval-role-node-orphan-task.md) |
| grep node_modules 被 .gitignore 过滤 | 判断组件库是否封装组件时 Grep node_modules 返回空误判「未封装」误用 antd 原生；先查 skill 组件清单，查包用 Read 读 types 入口 d.ts | [grep-node-modules-ignored-by-gitignore.md](./grep-node-modules-ignored-by-gitignore.md) |
