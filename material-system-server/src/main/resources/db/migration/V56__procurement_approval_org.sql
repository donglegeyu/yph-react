-- ============================================================
-- V56: 采购审批流权限数据（壹品慧采购管理部权责手册 2026-07-29）
--
-- 目标：为「常规采购申请」审批流补齐组织层级 + 审批角色 + 审批用户
--
-- 组织层级（sys_dept.org_level，公司级节点用于流程路由）：
--   GROUP=壹品慧总公司 / PRO=专业公司 / PROVINCE=省公司 / SUB=分子公司 / DEPT=职能部门
-- 路由规则：发起时沿部门链找最近的公司级节点，按 org_level 选模板：
--   GROUP→总公司流程 / PRO→专业公司流程 / PROVINCE→省公司流程 / SUB→分子公司流程
--   （专业公司下属公司 org_level=SUB，挂 PRO 下，走分子公司流程）
--
-- 角色解析约定（引擎 role-in-org 改造后生效）：
--   角色节点 = 沿申请人部门链向上（含本级），在最近的公司级节点范围内
--   找持有该角色的用户；总部角色在链到顶（总公司）时解析。
--   「省公司采购BP」节点对专业公司下属公司会解析到专业公司采购BP
--   （沿链向上第一个持有 ROLE_PURCHASE_BP 的公司级节点）。
--
-- 密码：全部种子账号初始密码 admin123（复用 admin 的 bcrypt hash），
--       生产环境上线前必须修改。
--
-- 幂等：全部 WHERE NOT EXISTS / @col_exists / 只补 NULL 的 UPDATE，可安全重跑
-- ============================================================

-- ---------- 1. sys_dept 增加 org_level 字段 ----------
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_dept' AND COLUMN_NAME = 'org_level');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_dept` ADD COLUMN `org_level` VARCHAR(20) DEFAULT NULL COMMENT ''组织层级：GROUP总公司/PRO专业公司/PROVINCE省公司/SUB分子公司/DEPT职能部门''',
  'SELECT ''already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 现有根节点「壹品慧公司」即总公司，补层级标记（只补空值，不覆盖）
UPDATE sys_dept SET org_level = 'GROUP'
WHERE dept_code = 'yph_hq' AND deleted = 0
  AND (org_level IS NULL OR org_level = '');

-- ---------- 2. 审批角色（11 个，对应权责手册全部审批角色） ----------
INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '财务经理', 'ROLE_FINANCE_MANAGER', 1, 101, 1, '常规采购申请会审角色（各级公司财务部）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_FINANCE_MANAGER' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '财务总监', 'ROLE_FINANCE_DIRECTOR', 1, 102, 1, '总部财务总监（总公司流程会审）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_FINANCE_DIRECTOR' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '采购经理', 'ROLE_PURCHASE_MANAGER', 1, 103, 1, '专业公司流程会审角色', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_PURCHASE_MANAGER' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '采购BP', 'ROLE_PURCHASE_BP', 1, 104, 1, '省公司/专业公司采购BP（分子公司流程节点）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_PURCHASE_BP' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '品类经理', 'ROLE_CATEGORY_MANAGER', 1, 105, 1, '总部品类经理（全流程必经节点）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_CATEGORY_MANAGER' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '采购负责人', 'ROLE_PURCHASE_DIRECTOR', 1, 106, 1, '总部采购负责人（≥10万金额节点）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_PURCHASE_DIRECTOR' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '采购管理部总助/副总', 'ROLE_PURCHASE_ASSISTANT', 1, 107, 1, '总部采购管理部总经理助理/副总经理（或签任一人）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_PURCHASE_ASSISTANT' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '总经理', 'ROLE_GM', 1, 108, 1, '公司总经理（专业公司/总公司，按公司范围解析）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_GM' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '执行总经理', 'ROLE_EXEC_GM', 1, 109, 1, '分子公司执行总经理（节点可显示为省公司总经理）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_EXEC_GM' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '采购分管领导', 'ROLE_PURCHASE_LEADER', 1, 110, 1, '总部采购分管领导（集采终审会审）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_PURCHASE_LEADER' AND deleted = 0);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate)
SELECT '董事长', 'ROLE_CHAIRMAN', 1, 111, 1, '董事长（集采终审）', 'CUSTOM', 0
WHERE NOT EXISTS (SELECT 1 FROM sys_role WHERE role_code = 'ROLE_CHAIRMAN' AND deleted = 0);

-- ---------- 3. 部门树（四级公司 + 职能部门） ----------
-- 说明：根节点复用已有「壹品慧公司 yph_hq」；密码无关；status=1
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '总部财务部', 'yph_hq_finance', 1, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_hq' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_hq_finance' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '总部采购管理部', 'yph_hq_procurement', 2, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_hq' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_hq_procurement' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '总部品类管理部', 'yph_hq_category', 3, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_hq' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_hq_category' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '示例专业公司', 'yph_pro', 10, 1, 'PRO'
FROM sys_dept p WHERE p.dept_code = 'yph_hq' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '专业公司财务部', 'yph_pro_finance', 1, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_pro' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro_finance' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '专业公司采购部', 'yph_pro_purchase', 2, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_pro' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro_purchase' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '专业公司采购BP部', 'yph_pro_bp', 3, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_pro' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro_bp' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '示例下属公司', 'yph_pro_sub', 1, 1, 'SUB'
FROM sys_dept p WHERE p.dept_code = 'yph_pro' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro_sub' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '下属公司财务部', 'yph_pro_sub_finance', 1, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_pro_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_pro_sub_finance' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '示例省公司', 'yph_province', 20, 1, 'PROVINCE'
FROM sys_dept p WHERE p.dept_code = 'yph_hq' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_province' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '省公司财务部', 'yph_province_finance', 1, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_province' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_province_finance' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '省公司采购BP部', 'yph_province_bp', 2, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_province' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_province_bp' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '示例分子公司', 'yph_sub', 1, 1, 'SUB'
FROM sys_dept p WHERE p.dept_code = 'yph_province' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_sub' AND deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, org_level)
SELECT p.id, '', '分子公司财务部', 'yph_sub_finance', 1, 1, 'DEPT'
FROM sys_dept p WHERE p.dept_code = 'yph_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept WHERE dept_code = 'yph_sub_finance' AND deleted = 0);

-- 新建部门 ancestors 重算（确定性，幂等）：父 ancestors + ',' + 父 id
UPDATE sys_dept c
JOIN sys_dept p ON c.parent_id = p.id AND p.deleted = 0
SET c.ancestors = CONCAT(p.ancestors, ',', p.id)
WHERE c.dept_code IN ('yph_hq_finance', 'yph_hq_procurement', 'yph_hq_category',
                      'yph_pro', 'yph_pro_finance', 'yph_pro_purchase', 'yph_pro_bp',
                      'yph_pro_sub', 'yph_pro_sub_finance',
                      'yph_province', 'yph_province_finance', 'yph_province_bp',
                      'yph_sub', 'yph_sub_finance')
  AND c.deleted = 0;

-- ---------- 4. 审批用户（18 个 + 1 个普通员工发起演示账号） ----------
-- 密码统一 admin123 的 bcrypt（复用 admin hash），生产环境必须修改
SET @pwd = (SELECT password FROM sys_user WHERE username = 'admin' AND deleted = 0 LIMIT 1);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_cwzj', @pwd, '总部财务总监', '总部财务总监', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_cwzj' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_cgfzr', @pwd, '总部采购负责人', '总部采购负责人', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq_procurement' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_cgfzr' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_pljl', @pwd, '总部品类经理', '总部品类经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq_category' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_pljl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_zz', @pwd, '采购管理部总助/副总', '采购管理部总助/副总', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq_procurement' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_zz' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_zj', @pwd, '总部总经理', '总部总经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_zj' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_zong_fgld', @pwd, '总部采购分管领导', '总部采购分管领导', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_zong_fgld' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_dsz', @pwd, '董事长', '董事长', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_hq' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_dsz' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_pro_zjl', @pwd, '专业公司总经理', '专业公司总经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_pro_zjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_pro_cwjl', @pwd, '专业公司财务经理', '专业公司财务经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_pro_cwjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_pro_cgjl', @pwd, '专业公司采购经理', '专业公司采购经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_purchase' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_pro_cgjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_pro_cgbp', @pwd, '专业公司采购BP', '专业公司采购BP', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_bp' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_pro_cgbp' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_prosub_zxjl', @pwd, '下属公司执行总经理', '下属公司执行总经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_sub' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_prosub_zxjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_prosub_cwjl', @pwd, '下属公司财务经理', '下属公司财务经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_sub_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_prosub_cwjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_prov_zjl', @pwd, '省公司总经理', '省公司总经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_province' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_prov_zjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_prov_cwjl', @pwd, '省公司财务经理', '省公司财务经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_province_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_prov_cwjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_prov_bp', @pwd, '省公司采购BP', '省公司采购BP', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_province_bp' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_prov_bp' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_sub_zxjl', @pwd, '分子公司执行总经理', '分子公司执行总经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_sub' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_sub_zxjl' AND deleted = 0);

INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_sub_cwjl', @pwd, '分子公司财务经理', '分子公司财务经理', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_sub_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_sub_cwjl' AND deleted = 0);

-- 普通员工发起演示账号（无审批角色，用于起草常规采购申请）
INSERT INTO sys_user (username, password, nickname, real_name, dept_id, status)
SELECT 'u_yg', @pwd, '演示员工', '演示员工', d.id, 1
FROM sys_dept d WHERE d.dept_code = 'yph_pro_sub_finance' AND d.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_user WHERE username = 'u_yg' AND deleted = 0);

-- ---------- 5. 部门负责人回填（只补空值，不覆盖已配置的负责人） ----------
UPDATE sys_dept d
JOIN (
  SELECT 'yph_hq_finance' AS dept_code, 'u_zong_cwzj' AS username UNION ALL
  SELECT 'yph_hq_procurement', 'u_zong_cgfzr' UNION ALL
  SELECT 'yph_hq_category', 'u_zong_pljl' UNION ALL
  SELECT 'yph_pro', 'u_pro_zjl' UNION ALL
  SELECT 'yph_pro_finance', 'u_pro_cwjl' UNION ALL
  SELECT 'yph_pro_purchase', 'u_pro_cgjl' UNION ALL
  SELECT 'yph_pro_bp', 'u_pro_cgbp' UNION ALL
  SELECT 'yph_pro_sub', 'u_prosub_zxjl' UNION ALL
  SELECT 'yph_pro_sub_finance', 'u_prosub_cwjl' UNION ALL
  SELECT 'yph_province', 'u_prov_zjl' UNION ALL
  SELECT 'yph_province_finance', 'u_prov_cwjl' UNION ALL
  SELECT 'yph_province_bp', 'u_prov_bp' UNION ALL
  SELECT 'yph_sub', 'u_sub_zxjl' UNION ALL
  SELECT 'yph_sub_finance', 'u_sub_cwjl'
) m ON m.dept_code = d.dept_code
JOIN sys_user u ON u.username = m.username AND u.deleted = 0
SET d.leader_user_id = u.id
WHERE d.deleted = 0
  AND (d.leader_user_id IS NULL OR d.leader_user_id = 0);

-- ---------- 6. 用户-角色绑定 ----------
INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_FINANCE_MANAGER'
  AND u.username IN ('u_pro_cwjl', 'u_prosub_cwjl', 'u_prov_cwjl', 'u_sub_cwjl')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_FINANCE_DIRECTOR'
  AND u.username = 'u_zong_cwzj'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_PURCHASE_MANAGER'
  AND u.username = 'u_pro_cgjl'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_PURCHASE_BP'
  AND u.username IN ('u_pro_cgbp', 'u_prov_bp')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_CATEGORY_MANAGER'
  AND u.username = 'u_zong_pljl'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_PURCHASE_DIRECTOR'
  AND u.username = 'u_zong_cgfzr'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_PURCHASE_ASSISTANT'
  AND u.username = 'u_zong_zz'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_GM'
  AND u.username IN ('u_zong_zj', 'u_pro_zjl', 'u_prov_zjl')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_EXEC_GM'
  AND u.username IN ('u_prosub_zxjl', 'u_sub_zxjl')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_PURCHASE_LEADER'
  AND u.username = 'u_zong_fgld'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

INSERT INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u, sys_role r
WHERE r.role_code = 'ROLE_CHAIRMAN'
  AND u.username = 'u_dsz'
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

-- ---------- 7. 用户绑定默认域（保证可登录进入系统） ----------
INSERT INTO sys_user_domain (user_id, domain_id, granted_at)
SELECT u.id, d.id, NOW()
FROM sys_user u, sys_domain d
WHERE d.domain_key = 'xingjiZM' AND d.deleted = 0
  AND u.username IN ('u_zong_cwzj', 'u_zong_cgfzr', 'u_zong_pljl', 'u_zong_zz',
                     'u_zong_zj', 'u_zong_fgld', 'u_dsz',
                     'u_pro_zjl', 'u_pro_cwjl', 'u_pro_cgjl', 'u_pro_cgbp',
                     'u_prosub_zxjl', 'u_prosub_cwjl',
                     'u_prov_zjl', 'u_prov_cwjl', 'u_prov_bp',
                     'u_sub_zxjl', 'u_sub_cwjl', 'u_yg')
  AND u.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_user_domain sud WHERE sud.user_id = u.id AND sud.domain_id = d.id);

SELECT 'V56 procurement approval org data done' AS msg;
