-- ============================================================
-- V57: 采购审批角色授权（补 V56 缺口）
--
-- V56 建了 11 个采购审批角色但未授权，登录后看不到审批中心。
-- 本脚本：
--   1. 11 个审批角色复制 ROLE_APPROVER 的授权轨（V55 口径）：
--      - approval:% 全部权限码（sys_role_permission）
--      - 审批中心 7 个菜单（sys_role_menu：审批中心/我的审批/待办/
--        我发起/已办/发起审批/抄送）
--   2. 新建「申请人」角色 ROLE_APPLICANT，仅挂发起审批最小集
--      （发起审批/我发起的/抄送我的 + 对应权限码），授予发起演示账号 u_yg
--
-- 幂等：全部 WHERE NOT EXISTS，可安全重跑
-- ============================================================

-- ---------- 1. 申请人角色 ----------
INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '申请人', 'ROLE_APPLICANT', 1, 100, 1, '常规采购申请发起人（仅发起/查看进度）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_APPLICANT' AND deleted = 0);

-- ---------- 2. 11 个审批角色：授权 approval:% 权限码（与 ROLE_APPROVER 同轨） ----------
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM sys_role r, sys_permission p
WHERE r.role_code IN (
      'ROLE_FINANCE_MANAGER', 'ROLE_FINANCE_DIRECTOR', 'ROLE_PURCHASE_MANAGER',
      'ROLE_PURCHASE_BP', 'ROLE_CATEGORY_MANAGER', 'ROLE_PURCHASE_DIRECTOR',
      'ROLE_PURCHASE_ASSISTANT', 'ROLE_GM', 'ROLE_EXEC_GM',
      'ROLE_PURCHASE_LEADER', 'ROLE_CHAIRMAN')
  AND r.deleted = 0
  AND p.code LIKE 'approval:%' AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_permission rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id);

-- ---------- 3. 11 个审批角色：挂审批中心菜单集（按 key 匹配，不含审批管理） ----------
INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT DISTINCT r.id, m.id, NOW()
FROM sys_role r, nav_menu m
WHERE r.role_code IN (
      'ROLE_FINANCE_MANAGER', 'ROLE_FINANCE_DIRECTOR', 'ROLE_PURCHASE_MANAGER',
      'ROLE_PURCHASE_BP', 'ROLE_CATEGORY_MANAGER', 'ROLE_PURCHASE_DIRECTOR',
      'ROLE_PURCHASE_ASSISTANT', 'ROLE_GM', 'ROLE_EXEC_GM',
      'ROLE_PURCHASE_LEADER', 'ROLE_CHAIRMAN')
  AND r.deleted = 0
  AND m.deleted = 0
  AND m.`key` IN ('approval-center', 'approval-my', 'approval-todo',
                  'approval-mine', 'approval-done', 'approval-start', 'approval-cc')
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu rm
    WHERE rm.role_id = r.id AND rm.menu_id = m.id);

-- ---------- 4. 申请人角色：发起审批最小集 ----------
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM sys_role r, sys_permission p
WHERE r.role_code = 'ROLE_APPLICANT' AND r.deleted = 0
  AND p.code IN ('approval:start:submit', 'approval:mine:view', 'approval:cc:view')
  AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_permission rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id);

INSERT INTO sys_role_menu (role_id, menu_id, create_time)
SELECT DISTINCT r.id, m.id, NOW()
FROM sys_role r, nav_menu m
WHERE r.role_code = 'ROLE_APPLICANT' AND r.deleted = 0
  AND m.deleted = 0
  AND m.`key` IN ('approval-center', 'approval-start', 'approval-mine', 'approval-cc')
  AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu rm
    WHERE rm.role_id = r.id AND rm.menu_id = m.id);

-- ---------- 5. 发起演示账号挂申请人角色 ----------
INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_APPLICANT'
  AND u.username = 'u_yg'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur
    WHERE ur.user_id = u.id AND ur.role_id = r.id);

SELECT 'V57 procurement roles grant done' AS msg;
