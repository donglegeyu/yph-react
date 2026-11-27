-- V63: 示例组织架构更名为业务化命名 + 补齐成员部门
-- 背景：将「示例专业公司/示例省公司」两套示例架构改为真实业务命名：
--   示例专业公司 → 管道直饮水科技公司（其下 示例下属公司 → 管道直饮水科技公司宜昌公司）
--   示例省公司   → 湖北省公司（其下 示例分子公司 → 武汉分子公司）
-- 本部与职能部门同步改名；成员按同级模式补齐（武汉分子公司本部+采购BP部、宜昌公司本部+采购部/采购BP部）。
-- 注意：dept_code 保持不变——后端 ensureCompanySelfDept 按 code 幂等创建「公司本级」节点，改 code 会产生重复节点。
-- 幂等：UPDATE 重复执行结果一致；INSERT 带 NOT EXISTS 防重复。

-- 1. 公司节点改名
UPDATE sys_dept SET dept_name = '管道直饮水科技公司' WHERE dept_code = 'yph_pro' AND deleted = 0;
UPDATE sys_dept SET dept_name = '湖北省公司'       WHERE dept_code = 'yph_province' AND deleted = 0;
UPDATE sys_dept SET dept_name = '武汉分子公司'     WHERE dept_code = 'yph_sub' AND deleted = 0;
UPDATE sys_dept SET dept_name = '管道直饮水科技公司宜昌公司' WHERE dept_code = 'yph_pro_sub' AND deleted = 0;

-- 2. 本部节点改名
UPDATE sys_dept SET dept_name = '管道直饮水科技公司本部' WHERE dept_code = 'yph_pro_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '湖北省公司本部'         WHERE dept_code = 'yph_province_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '武汉分子公司本部'       WHERE dept_code = 'yph_sub_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '宜昌公司本部'           WHERE dept_code = 'yph_pro_sub_main' AND deleted = 0;

-- 3. 职能部门改名（对齐新公司名）
UPDATE sys_dept SET dept_name = '管道直饮水科技公司财务部'   WHERE dept_code = 'yph_pro_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '管道直饮水科技公司采购部'   WHERE dept_code = 'yph_pro_purchase' AND deleted = 0;
UPDATE sys_dept SET dept_name = '管道直饮水科技公司采购BP部' WHERE dept_code = 'yph_pro_bp' AND deleted = 0;
UPDATE sys_dept SET dept_name = '湖北省公司财务部'           WHERE dept_code = 'yph_province_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '湖北省公司采购BP部'         WHERE dept_code = 'yph_province_bp' AND deleted = 0;
UPDATE sys_dept SET dept_name = '武汉分子公司财务部'         WHERE dept_code = 'yph_sub_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '宜昌公司财务部'             WHERE dept_code = 'yph_pro_sub_finance' AND deleted = 0;

-- 4. 补齐成员部门（对齐同级模式）
-- 4.1 武汉分子公司本部 + 采购BP部（对齐湖北省公司本部：财务部+采购BP部）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '武汉分子公司采购BP部', 'wuhan_sub_bp', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'wuhan_sub_bp' AND x.deleted = 0);

-- 4.2 宜昌公司本部 + 采购部 / 采购BP部（对齐专业公司本部：财务部+采购部+采购BP部）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '宜昌公司采购部', 'yichang_purchase', 2, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yichang_purchase' AND x.deleted = 0);

INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), '宜昌公司采购BP部', 'yichang_bp', 3, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.dept_code = 'yph_pro_sub_main' AND p.deleted = 0
  AND NOT EXISTS (SELECT 1 FROM sys_dept x WHERE x.dept_code = 'yichang_bp' AND x.deleted = 0);
