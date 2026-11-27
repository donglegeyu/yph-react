-- ============================================================
-- V55: 修复 BUG-02/BUG-05 + 体验项 P-2（E2E 测试报告 2026-11-24）
-- 1. 审批中心 12 个按钮权限码入库（sys_permission），挂对应父菜单（走推导轨）
-- 2. 新建「审批人」角色 ROLE_APPROVER，显式授权全部审批权限码（走显式轨）
-- 3. 审批人角色挂「我的审批」菜单集（不含审批管理，管理仍仅 admin）
-- 4. 6 个演示审批账号（dev_leader/dev_zhang/legal/vp/ceo/hr）挂审批人角色
-- 5. ROLE_SALES 显式补 api:craftsman-application:create/update（P-2 销售可发起）
-- 6. craftsman_application + applicant_user_id（BUG-05 真实申请人 userId 落库）
-- 幂等：全部 WHERE NOT EXISTS / @col_exists 判断，可安全重跑
-- ============================================================

-- ---------- 1. 审批权限码入库 ----------
-- 1.1 审批人操作类（挂待办/我发起/已办/抄送/发起审批菜单）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:todo:view', 'API', pg.id, m.path, m.id, '查看待办'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-todo' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-todo' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:todo:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:todo:approve', 'API', pg.id, m.path, m.id, '审批通过'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-todo' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-todo' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:todo:approve' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:todo:reject', 'API', pg.id, m.path, m.id, '审批驳回'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-todo' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-todo' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:todo:reject' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:mine:view', 'API', pg.id, m.path, m.id, '查看我发起的'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-mine' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-mine' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:mine:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:done:view', 'API', pg.id, m.path, m.id, '查看已办'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-done' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-done' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:done:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:cc:view', 'API', pg.id, m.path, m.id, '查看抄送'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-cc' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-cc' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:cc:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:start:submit', 'API', pg.id, m.path, m.id, '提交审批'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-start' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-start' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:start:submit' AND p.deleted = 0);

-- 1.2 审批管理类（挂流程定义/审批统计/业务流程配置菜单，仅 admin 挂菜单故无推导，显式轨授权）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:process:view', 'API', pg.id, m.path, m.id, '查看流程定义'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-process' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-process' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:process:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:process:publish', 'API', pg.id, m.path, m.id, '发布流程'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-process' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-process' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:process:publish' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:process:disable', 'API', pg.id, m.path, m.id, '停用流程'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-process' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-process' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:process:disable' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:stats:view', 'API', pg.id, m.path, m.id, '查看审批统计'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-stats' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-stats' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:stats:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:binding:view', 'API', pg.id, m.path, m.id, '查看业务流程配置'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-business-binding' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-business-binding' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:binding:view' AND p.deleted = 0);

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT 'approval:binding:manage', 'API', pg.id, m.path, m.id, '维护业务流程配置'
FROM nav_menu m
JOIN sys_permission pg ON pg.code = 'page:approval-admin-business-binding' AND pg.type = 'PAGE'
WHERE m.`key` = 'approval-admin-business-binding' AND m.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_permission p WHERE p.code = 'approval:binding:manage' AND p.deleted = 0);

-- ---------- 2. 审批人角色 ----------
INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, type, remark, can_delegate)
SELECT '审批人', 'ROLE_APPROVER', 1, 5, 1, 'CUSTOM', '审批中心业务审批角色（E2E 修复 V55）', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_APPROVER' AND deleted = 0);

-- ---------- 3. 审批人角色显式授权（12 个审批权限码） ----------
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM sys_role r, sys_permission p
WHERE r.role_code = 'ROLE_APPROVER'
  AND p.code LIKE 'approval:%' AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_permission rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- ---------- 4. 审批人角色挂「我的审批」菜单集（不含审批管理） ----------
INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT DISTINCT r.id, m.id, NOW()
FROM sys_role r, nav_menu m
WHERE r.role_code = 'ROLE_APPROVER'
  AND m.deleted = 0
  AND m.id IN (88, 115, 89, 90, 91, 92, 107)
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu rm
    WHERE rm.role_id = r.id AND rm.menu_id = m.id
  );

-- ---------- 5. 演示审批账号挂审批人角色 ----------
INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_APPROVER'
  AND u.username IN ('dev_leader', 'dev_zhang', 'legal', 'vp', 'ceo', 'hr')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur
    WHERE ur.user_id = u.id AND ur.role_id = r.id
  );

-- ---------- 6. ROLE_SALES 显式补工匠申请操作权限（P-2） ----------
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM sys_role r, sys_permission p
WHERE r.role_code = 'ROLE_SALES'
  AND p.code IN ('api:craftsman-application:create', 'api:craftsman-application:update')
  AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_permission rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- ---------- 7. craftsman_application + applicant_user_id（BUG-05） ----------
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'craftsman_application'
    AND COLUMN_NAME = 'applicant_user_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE craftsman_application ADD COLUMN applicant_user_id BIGINT NULL COMMENT ''申请人系统用户ID（BUG-05 修复：审批结果消息收件人）'' AFTER applicant',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
