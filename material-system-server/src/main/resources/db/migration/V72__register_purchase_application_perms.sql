-- ============================================================
-- V72: 注册常规采购申请权限码并授权（补 V70 缺口）
--
-- 背景：V70 建 purchase_application 相关表，PurchaseApplicationController
--       五个写接口标注 @RequirePerm("api:purchase-application:*")，但权限码
--       从未注册，除 admin 外无人可创建/编辑/提交/撤回/删除常规采购申请。
-- 本脚本（口径与 V43/V57 一致，全量 NOT EXISTS 幂等）：
--   1. PAGE 权限点 page:purchase-apply-regular（关联菜单 118 常规采购）
--   2. API 五件套 api:purchase-application:create/update/submit/revoke/delete
--      （码值与 Controller @RequirePerm 一致，parent 挂 PAGE 点，source_id=118）
--   3. 授权 ROLE_APPLICANT（申请人）+ ROLE_DEV（研发人员）
--   4. 补挂发起演示账号 u_pro_cgbp / u_prov_bp → ROLE_APPLICANT
-- ============================================================

-- ---------- 1. PAGE 权限点 ----------
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'page:purchase-apply-regular', 'PAGE', NULL, m.path, m.id, m.label
FROM nav_menu m
WHERE m.`key` = 'purchase-apply-regular'
  AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'page:purchase-apply-regular');

-- ---------- 2. API 五件套（码值与 PurchaseApplicationController @RequirePerm 一致） ----------
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'api:purchase-application:create', 'API', pg.id, m.path, m.id, CONCAT(m.label, '-新增')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:purchase-apply-regular' AND pg.type = 'PAGE'
WHERE m.`key` = 'purchase-apply-regular' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'api:purchase-application:create');

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'api:purchase-application:update', 'API', pg.id, m.path, m.id, CONCAT(m.label, '-编辑')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:purchase-apply-regular' AND pg.type = 'PAGE'
WHERE m.`key` = 'purchase-apply-regular' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'api:purchase-application:update');

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'api:purchase-application:submit', 'API', pg.id, m.path, m.id, CONCAT(m.label, '-提交')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:purchase-apply-regular' AND pg.type = 'PAGE'
WHERE m.`key` = 'purchase-apply-regular' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'api:purchase-application:submit');

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'api:purchase-application:revoke', 'API', pg.id, m.path, m.id, CONCAT(m.label, '-撤回')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:purchase-apply-regular' AND pg.type = 'PAGE'
WHERE m.`key` = 'purchase-apply-regular' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'api:purchase-application:revoke');

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'api:purchase-application:delete', 'API', pg.id, m.path, m.id, CONCAT(m.label, '-删除')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:purchase-apply-regular' AND pg.type = 'PAGE'
WHERE m.`key` = 'purchase-apply-regular' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'api:purchase-application:delete');

-- ---------- 3. 授权 ROLE_APPLICANT + ROLE_DEV（PAGE 点 + API 五件套） ----------
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM sys_role r, sys_permission p
WHERE r.role_code IN ('ROLE_APPLICANT', 'ROLE_DEV') AND r.deleted = 0
  AND p.code IN (
      'page:purchase-apply-regular',
      'api:purchase-application:create', 'api:purchase-application:update',
      'api:purchase-application:submit', 'api:purchase-application:revoke',
      'api:purchase-application:delete')
  AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_permission rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id);

-- ---------- 4. 补挂发起演示账号 → ROLE_APPLICANT ----------
-- dev_leader 已有 ROLE_DEV 无需补挂；u_pro_cgbp（孙浩然，专业公司链）、
-- u_prov_bp（杨帆，省公司链）验证时需发起申请
INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_APPLICANT' AND r.deleted = 0
  AND u.username IN ('u_pro_cgbp', 'u_prov_bp')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur
    WHERE ur.user_id = u.id AND ur.role_id = r.id);

SELECT 'V72 purchase application perms registered' AS msg;
