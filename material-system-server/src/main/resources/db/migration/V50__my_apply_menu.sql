-- V50: P3 权限自助申请——「我的申请」菜单 + 权限码 + 全角色菜单挂载
-- 背景：员工自助申请域权限（sys_auth_apply）→ 审批 → 通过后自动授权（V48/V49 已建表）。
--       本脚本为「我的申请」页面提供菜单入口与权限额度（额度轨：角色勾菜单 → 权限点派生）。
-- 幂等口径：nav_menu / sys_permission / sys_role_menu 均 WHERE NOT EXISTS，可重复执行。
-- 不写 UPDATE（遵守「不覆盖用户菜单配置」规则）。

-- 1. nav_menu：审批中心下新增「我的申请」（parent=审批中心 88，sort=8 排在流程定义之后）
INSERT INTO nav_menu (`key`, label, path, component, perms, visible, menu_category, icon, sort, status, parent_id, level, menu_type, deleted)
SELECT 'my-apply', '我的申请', '/approval/my-apply', 'approval/MyApply', NULL, 1, 'C', 'list', 8, 1, 88, 2, '业务菜单', 0
WHERE NOT EXISTS (SELECT 1 FROM nav_menu WHERE `key` = 'my-apply' AND deleted = 0);

-- 2. sys_permission：PAGE 权限点（照 V40/V43 口径）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('page:', m.`key`), 'PAGE', NULL, m.path, m.id, m.label
FROM nav_menu m
WHERE m.`key` = 'my-apply'
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('page:', m.`key`)
  );

-- 3. sys_permission：API 权限码（create=提交申请 / cancel=撤销申请），挂在 PAGE 下
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':create'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-提交')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` = 'my-apply'
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':create')
  );

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':cancel'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-撤销')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` = 'my-apply'
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':cancel')
  );

-- 4. sys_role_menu：挂载到全部角色（自助申请入口对全员开放，审批人由流程定义控制）
INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT r.id, m.id, NOW()
FROM sys_role r
CROSS JOIN nav_menu m
WHERE m.`key` = 'my-apply'
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu rm
    WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );
