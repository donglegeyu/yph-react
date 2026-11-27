-- ============================================================
-- V68__add_purchase_apply_menus.sql
-- 招采中心新增二级菜单：采购申请
-- 采购申请下三级菜单：常规采购（列表页 /purchase-apply/regular，新增页为其子路由 /purchase-apply/regular/create）
-- 同步默认域与超管角色
-- 所有 INSERT 均为幂等：按 key 判重，已存在则跳过
-- ============================================================

-- 1. 新增二级目录「采购申请」（幂等）
INSERT INTO nav_menu (`key`, label, path, icon, sort, status, parent_id, level, menu_type)
SELECT 'purchase-apply-center', '采购申请', NULL, 'file-application', 1, 1,
    (SELECT id FROM (SELECT id FROM nav_menu WHERE `key`='bidding-center' AND deleted=0 LIMIT 1) t), 1, '业务菜单'
WHERE NOT EXISTS (SELECT 1 FROM nav_menu WHERE `key`='purchase-apply-center' AND deleted=0);

-- 2. 新增三级菜单「常规采购」（幂等）
INSERT INTO nav_menu (`key`, label, path, icon, sort, status, parent_id, level, menu_type)
SELECT 'purchase-apply-regular', '常规采购', '/purchase-apply/regular', 'file-text', 1, 1,
    (SELECT id FROM (SELECT id FROM nav_menu WHERE `key`='purchase-apply-center' AND deleted=0 LIMIT 1) t), 2, '业务菜单'
WHERE NOT EXISTS (SELECT 1 FROM nav_menu WHERE `key`='purchase-apply-regular' AND deleted=0);

-- 3. 同步到默认域（幂等：已存在则跳过）
INSERT INTO sys_domain_menu (domain_id, menu_id, custom_label, sort)
SELECT d.id, m.id, m.label, m.sort
FROM nav_menu m
CROSS JOIN sys_domain d
WHERE d.is_default = 1 AND d.status = 1
  AND m.`key` IN ('purchase-apply-center', 'purchase-apply-regular')
  AND m.deleted = 0 AND m.status = 1
  AND NOT EXISTS (
    SELECT 1 FROM sys_domain_menu sdm
    WHERE sdm.domain_id = d.id AND sdm.menu_id = m.id
  );

-- 4. 同步超管角色权限（幂等）
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id
FROM sys_role r
JOIN nav_menu m ON m.`key` IN ('purchase-apply-center', 'purchase-apply-regular')
WHERE r.role_code = 'ROLE_ADMIN'
  AND m.deleted = 0 AND m.status = 1
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu srm
    WHERE srm.role_id = r.id AND srm.menu_id = m.id
  );
