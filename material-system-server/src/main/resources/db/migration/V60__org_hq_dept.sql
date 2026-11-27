-- V60: 组织结构调整——公司直属职能部门归拢到「{公司名}本部」
-- 1) 每个公司新建「{公司名}本部」部门（dept_code = {code}_main）
-- 2) 公司直属部门（本级 _self 除外）全部移入本部，子孙 ancestors 重算
-- 3) 公司本级（{code}_self）统一改名「总经办」（承接公司级领导）
-- 幂等：重复执行无副作用（INSERT 带 NOT EXISTS，UPDATE 重复执行结果一致）

-- 1. 新建本部部门（挂公司下，DEPARTMENT 类型）
INSERT INTO sys_dept (parent_id, ancestors, dept_name, dept_code, sort_order, status, node_type, org_level)
SELECT p.id, CONCAT(p.ancestors, ',', p.id), CONCAT(p.dept_name, '本部'), CONCAT(p.dept_code, '_main'), 1, 1, 'DEPARTMENT', NULL
FROM sys_dept p
WHERE p.node_type = 'COMPANY'
  AND p.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM (
      SELECT id FROM sys_dept x WHERE x.dept_code = CONCAT(p.dept_code, '_main') AND x.deleted = 0
    ) chk
  );

-- 2. 公司直属部门移入本部（本级 _self 保持直属公司）
UPDATE sys_dept c
JOIN sys_dept p ON c.parent_id = p.id AND p.node_type = 'COMPANY' AND p.deleted = 0
JOIN sys_dept m ON m.dept_code = CONCAT(p.dept_code, '_main') AND m.deleted = 0
SET c.parent_id = m.id,
    c.ancestors = CONCAT(m.ancestors, ',', m.id)
WHERE c.node_type = 'DEPARTMENT'
  AND c.deleted = 0
  AND c.dept_code <> CONCAT(p.dept_code, '_self');

-- 3. 被移动部门的子孙 ancestors 重算（老公司路径前缀 → 本部路径前缀）
--    仅替换前缀 p.ancestors,p.id → m.ancestors,m.id，部门自身 id 及更深层级保留
UPDATE sys_dept g
JOIN sys_dept p ON p.node_type = 'COMPANY' AND p.deleted = 0
JOIN sys_dept m ON m.dept_code = CONCAT(p.dept_code, '_main') AND m.deleted = 0
JOIN sys_dept d ON d.parent_id = m.id AND d.deleted = 0 AND d.node_type = 'DEPARTMENT'
SET g.ancestors = CONCAT(m.ancestors, ',', m.id,
    SUBSTRING(g.ancestors, CHAR_LENGTH(p.ancestors) + CHAR_LENGTH(p.id) + 1))
WHERE g.deleted = 0
  AND g.ancestors LIKE CONCAT(p.ancestors, ',', p.id, ',', d.id, ',%');

-- 4. 公司本级统一改名「总经办」
UPDATE sys_dept
SET dept_name = '总经办'
WHERE node_type = 'DEPARTMENT'
  AND deleted = 0
  AND dept_code LIKE '%\_self';
