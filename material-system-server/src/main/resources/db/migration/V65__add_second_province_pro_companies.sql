-- V65: 新增第二家省公司、第二家专业公司（省公司×2、专业公司×2，各带分子公司）
-- 结构与现有省公司/专业公司完全一致：公司 → 总经办 + 本部（职能部门） + 分子公司（总经办 + 本部 + 职能部门）
-- 幂等：全部 INSERT ... WHERE NOT EXISTS（按 dept_code 判重）；UPDATE 重复执行结果一致
-- 排序：省公司组 sort 20/21，专业公司组 sort 30/31（省公司组在前）

-- 0. 专业公司排序调整为 30（其后插入的第二家专业公司为 31）
UPDATE sys_dept SET sort_order = 30 WHERE dept_code = 'yph_pro' AND deleted = 0;

-- ===== 1. 第二家省公司（yph_province2，挂壹品慧集团 id=1 下） =====
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT 1, '0,1', '省公司', 'yph_province2', 21, 1, 'COMPANY', 'PROVINCE'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2' AND x.deleted = 0);

-- 总经办（_self）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '总经办', 'yph_province2_self', 0, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_self' AND x.deleted = 0);

-- 本部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '本部', 'yph_province2_main', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_main' AND x.deleted = 0);

-- 本部-财务部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '财务部', 'yph_province2_finance', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_finance' AND x.deleted = 0);

-- 本部-采购BP部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购BP部', 'yph_province2_bp', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_bp' AND x.deleted = 0);

-- 分子公司（COMPANY/SUB）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '省-分子公司', 'yph_province2_sub', 2, 1, 'COMPANY', 'SUB'
FROM sys_dept p
WHERE p.dept_code = 'yph_province2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_sub' AND x.deleted = 0);

-- 分子公司-总经办
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '总经办', 'yph_province2_sub_self', 0, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_sub_self' AND x.deleted = 0);

-- 分子公司-本部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '本部', 'yph_province2_sub_main', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_sub_main' AND x.deleted = 0);

-- 分子公司本部-财务部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '财务部', 'yph_province2_sub_finance', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_sub_finance' AND x.deleted = 0);

-- 分子公司本部-采购BP部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购BP部', 'yph_province2_sub_bp', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_province2_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_province2_sub_bp' AND x.deleted = 0);

-- ===== 2. 第二家专业公司（yph_pro2，挂壹品慧集团 id=1 下） =====
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT 1, '0,1', '专业公司', 'yph_pro2', 31, 1, 'COMPANY', 'PRO'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2' AND x.deleted = 0);

-- 总经办（_self）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '总经办', 'yph_pro2_self', 0, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_self' AND x.deleted = 0);

-- 本部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '本部', 'yph_pro2_main', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_main' AND x.deleted = 0);

-- 本部-财务部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '财务部', 'yph_pro2_finance', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_finance' AND x.deleted = 0);

-- 本部-采购部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购部', 'yph_pro2_purchase', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_purchase' AND x.deleted = 0);

-- 本部-采购BP部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购BP部', 'yph_pro2_bp', 3, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_bp' AND x.deleted = 0);

-- 分子公司（COMPANY/SUB）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '专-分子公司', 'yph_pro2_sub', 2, 1, 'COMPANY', 'SUB'
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub' AND x.deleted = 0);

-- 分子公司-总经办
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '总经办', 'yph_pro2_sub_self', 0, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub_self' AND x.deleted = 0);

-- 分子公司-本部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '本部', 'yph_pro2_sub_main', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_sub' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub_main' AND x.deleted = 0);

-- 分子公司本部-财务部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '财务部', 'yph_pro2_sub_finance', 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub_finance' AND x.deleted = 0);

-- 分子公司本部-采购部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购部', 'yph_pro2_sub_purchase', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub_purchase' AND x.deleted = 0);

-- 分子公司本部-采购BP部
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '采购BP部', 'yph_pro2_sub_bp', 3, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro2_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yph_pro2_sub_bp' AND x.deleted = 0);
