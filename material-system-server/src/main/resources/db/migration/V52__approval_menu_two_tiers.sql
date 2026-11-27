-- V52: 审批中心菜单层级重组——二级目录化（用户决策 2026-11-20）
-- 结构：审批中心(88, level=0)
--   ├─ 我的审批(新目录, level=1): 待办任务89 → 已办任务91 → 我发起的90 → 发起审批92 → 抄送我的107
--   └─ 审批管理(新目录, level=1): 审批统计94 → 业务流程配置111 → 流程定义93 → 域申请管理-测试114
-- 幂等口径：目录 WHERE NOT EXISTS；子菜单挂载按固定 id+sort 的 UPDATE，重放结果一致；
--           目录角色挂载 = 其子菜单挂载角色的并集（不扩大、不缩小现有可见范围：
--           「我的审批」子菜单仅 admin 挂载 → 目录仅 admin；「审批管理」含全角色可见的 114 → 目录全角色）。

-- 1. 新增二级目录
INSERT INTO nav_menu (`key`, label, path, component, perms, visible, menu_category, icon, sort, status, parent_id, level, menu_type, deleted)
SELECT 'approval-my', '我的审批', '', NULL, NULL, 1, 'M', 'order', 1, 1, 88, 1, '业务菜单', 0
WHERE NOT EXISTS (SELECT 1 FROM nav_menu WHERE `key` = 'approval-my' AND deleted = 0);

INSERT INTO nav_menu (`key`, label, path, component, perms, visible, menu_category, icon, sort, status, parent_id, level, menu_type, deleted)
SELECT 'approval-admin', '审批管理', '', NULL, NULL, 1, 'M', 'setting', 2, 1, 88, 1, '业务菜单', 0
WHERE NOT EXISTS (SELECT 1 FROM nav_menu WHERE `key` = 'approval-admin' AND deleted = 0);

-- 2. 子菜单挂载到新目录 + 按用户指定顺序重排 sort（顺带统一 level=2，消除 V50 的 level 不一致）
-- 我的审批
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 1 WHERE n.id = 89 AND n.deleted = 0;  -- 待办任务
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 2 WHERE n.id = 91 AND n.deleted = 0;  -- 已办任务
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 3 WHERE n.id = 90 AND n.deleted = 0;  -- 我发起的
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 4 WHERE n.id = 92 AND n.deleted = 0;  -- 发起审批
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 5 WHERE n.id = 107 AND n.deleted = 0; -- 抄送我的
-- 审批管理
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-admin' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 1 WHERE n.id = 94 AND n.deleted = 0;  -- 审批统计
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-admin' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 2 WHERE n.id = 111 AND n.deleted = 0; -- 业务流程配置
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-admin' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 3 WHERE n.id = 93 AND n.deleted = 0;  -- 流程定义
UPDATE nav_menu n JOIN nav_menu d ON d.`key` = 'approval-admin' AND d.deleted = 0
SET n.parent_id = d.id, n.level = 2, n.sort = 4 WHERE n.id = 114 AND n.deleted = 0; -- 域申请管理-测试

-- 3. 目录角色挂载 = 子菜单挂载角色的并集
INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT DISTINCT rm.role_id, d.id, NOW()
FROM sys_role_menu rm
JOIN nav_menu d ON d.`key` = 'approval-my' AND d.deleted = 0
WHERE rm.menu_id IN (89, 90, 91, 92, 107)
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu x WHERE x.role_id = rm.role_id AND x.menu_id = d.id
  );

INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT DISTINCT rm.role_id, d.id, NOW()
FROM sys_role_menu rm
JOIN nav_menu d ON d.`key` = 'approval-admin' AND d.deleted = 0
WHERE rm.menu_id IN (93, 94, 111, 114)
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu x WHERE x.role_id = rm.role_id AND x.menu_id = d.id
  );
