-- V62: 修复 V60/V61 造成的 ancestors 与 parent_id 数据损坏
-- 根因：
--   1) V60 步骤2 漏豁免 _main，本部被移到自己名下（parent_id=自身）
--   2) V61 公式多加一次 m.id（m.ancestors 已含 m.id）
--   3) 本部自挂后满足 d.parent_id=m.id，销售部被误判为本部的子节点
-- ancestors 语义：根(0)到 parent 的 id 链，不含自身 id
-- 目标状态：
--   本部 _main        : parent_id=公司id, ancestors={公司ancestors},{公司id}
--   本部直属部门       : parent_id=本部id, ancestors={本部ancestors},{本部id}
--   本部直属部门的子节点: ancestors={部门ancestors},{部门id}
-- 幂等：全部为语义级 SET，重复执行结果相同。

-- 1. 本部挂回公司（parent_id 与 ancestors 一并按语义重算）
UPDATE sys_dept m
JOIN sys_dept p ON p.node_type = 'COMPANY' AND p.deleted = 0
  AND m.dept_code = CONCAT(p.dept_code, '_main')
SET m.parent_id = p.id,
    m.ancestors = CONCAT(p.ancestors, ',', p.id)
WHERE m.node_type = 'DEPARTMENT' AND m.deleted = 0;

-- 2. 本部直属部门 ancestors 重算（= 根到本部的链；语句1后本部已不自挂，不会命中自身）
UPDATE sys_dept d
JOIN sys_dept p ON p.node_type = 'COMPANY' AND p.deleted = 0
JOIN sys_dept m ON m.dept_code = CONCAT(p.dept_code, '_main') AND m.deleted = 0
SET d.ancestors = CONCAT(m.ancestors, ',', m.id)
WHERE d.parent_id = m.id AND d.deleted = 0 AND d.node_type = 'DEPARTMENT';

-- 3. 本部直属部门的直接子节点 ancestors 重算（= 根到部门的链；当前最深两层）
UPDATE sys_dept g
JOIN sys_dept d ON g.parent_id = d.id AND d.deleted = 0
JOIN sys_dept m ON d.parent_id = m.id AND m.node_type = 'DEPARTMENT' AND m.deleted = 0
  AND m.dept_code LIKE '%\_main'
SET g.ancestors = CONCAT(d.ancestors, ',', d.id)
WHERE g.deleted = 0;
