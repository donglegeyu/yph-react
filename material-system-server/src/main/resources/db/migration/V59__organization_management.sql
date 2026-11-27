-- ============================================================
-- V59: 「部门管理」升级为「组织管理」（公司/部门双层级）
--
-- 背景：
--   组织树分两类节点：公司（COMPANY）/ 部门（DEPARTMENT）。
--   - 公司可挂公司（或根）；部门挂公司或部门下；部门不能当公司的父级
--   - 公司单选身份标签：总公司 GROUP / 省公司 PROVINCE / 专业公司 PRO / 分子公司 SUB
--     （沿用 sys_dept.org_level 存储，是采购审批流路由依据）；部门节点 org_level 置 NULL
--   - 成员只能挂部门；公司级领导放每个公司自动创建的「公司本级」部门
--     （dept_code = 公司code + '_self'）
--   - 菜单/权限码 department-management → organization-management（id 不变，角色绑定保留）
--   - 后端 API 路径 /api/sys/depts 保持不变
--
-- 幂等：@col_exists / WHERE NOT EXISTS / 条件 UPDATE，可安全重跑
-- ============================================================

-- ---------- 1. sys_dept 增加 node_type 字段 ----------
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_dept' AND COLUMN_NAME = 'node_type');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_dept` ADD COLUMN `node_type` VARCHAR(20) NOT NULL DEFAULT ''DEPARTMENT'' COMMENT ''节点类型：COMPANY公司/DEPARTMENT部门''',
  'SELECT ''already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------- 2. 回填 node_type ----------
-- org_level 是公司身份标签的节点 → COMPANY；其余（NULL / DEPT / 未知值）→ DEPARTMENT
UPDATE sys_dept SET node_type = 'COMPANY'
WHERE deleted = 0 AND org_level IN ('GROUP', 'PRO', 'PROVINCE', 'SUB');

UPDATE sys_dept SET node_type = 'DEPARTMENT'
WHERE deleted = 0 AND (org_level IS NULL OR org_level NOT IN ('GROUP', 'PRO', 'PROVINCE', 'SUB'));

-- ---------- 3. 部门节点 org_level 置 NULL（身份标签仅公司节点使用） ----------
UPDATE sys_dept SET org_level = NULL
WHERE deleted = 0 AND node_type = 'DEPARTMENT' AND org_level IS NOT NULL;

-- ---------- 4. 每个公司节点自动创建「公司本级」部门（承接公司级领导成员） ----------
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), CONCAT(p.dept_name, '本级'),
       CONCAT(p.dept_code, '_self'), 0, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.node_type = 'COMPANY' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept c
                  WHERE c.dept_code = CONCAT(p.dept_code, '_self') AND c.deleted = 0);

-- ---------- 5. 挂在公司节点上的用户迁移到对应「公司本级」部门 ----------
-- 成员只能挂部门节点（sys_dept），公司节点不留直接成员
UPDATE sys_user u
JOIN sys_dept d ON u.dept_id = d.id AND d.deleted = 0 AND d.node_type = 'COMPANY'
JOIN sys_dept s ON s.dept_code = CONCAT(d.dept_code, '_self') AND s.deleted = 0
SET u.dept_id = s.id
WHERE u.deleted = 0;

-- ---------- 6. 菜单改名（key 按 init SQL 语义匹配，兼容全新环境初始化） ----------
UPDATE nav_menu
SET `key` = 'organization-management', label = '组织管理', path = '/organization-management'
WHERE `key` = 'department-management' OR id = 57;

-- ---------- 7. 权限码改名（id 不变，角色绑定自动保留） ----------
UPDATE sys_permission
SET code = 'page:organization-management', label = '组织管理', menu_path = '/organization-management'
WHERE code = 'page:department-management';

UPDATE sys_permission
SET code = 'api:organization-management:create', label = '组织管理-新增', menu_path = '/organization-management'
WHERE code = 'api:department-management:create';

UPDATE sys_permission
SET code = 'api:organization-management:update', label = '组织管理-编辑', menu_path = '/organization-management'
WHERE code = 'api:department-management:update';

UPDATE sys_permission
SET code = 'api:organization-management:delete', label = '组织管理-删除', menu_path = '/organization-management'
WHERE code = 'api:department-management:delete';

UPDATE sys_permission
SET code = 'api:organization-management:export', label = '组织管理-导出', menu_path = '/organization-management'
WHERE code = 'api:department-management:export';
