-- V61: 修复 V60 步骤3 遗漏——本部直属部门的直接子节点 ancestors 未重算
-- 原因：LIKE '{公司路径},{d.id},%' 只匹配有更深层级的记录，
--       直接子节点路径恰好等于 '{公司路径},{d.id}'（无尾逗号）未被匹配。
-- 示例：华东/华北销售组 '0,1,3' → '0,1,29,3'（销售部已移入壹品慧公司本部 id=29）
-- 幂等：更新后新路径不再命中老前缀模式，重复执行无副作用。

-- 本部直属部门 d 的全部子孙（直接子节点 + 更深层级）ancestors 前缀重算：
--   老前缀 {p.ancestors},{p.id},{d.id} → 新前缀 {m.ancestors},{m.id},{d.id}
--   前缀边界校验：长度恰好相等（直接子节点）或后续字符为逗号（更深层级），
--   防止 '0,1,3' 误匹配 '0,1,30' 这类 id 前缀混淆。
UPDATE sys_dept g
JOIN sys_dept p ON p.node_type = 'COMPANY' AND p.deleted = 0
JOIN sys_dept m ON m.dept_code = CONCAT(p.dept_code, '_main') AND m.deleted = 0
JOIN sys_dept d ON d.parent_id = m.id AND d.deleted = 0 AND d.node_type = 'DEPARTMENT'
SET g.ancestors = CONCAT(m.ancestors, ',', m.id, ',', d.id,
    SUBSTRING(g.ancestors, CHAR_LENGTH(CONCAT(p.ancestors, ',', p.id, ',', d.id)) + 1))
WHERE g.deleted = 0
  AND g.ancestors LIKE CONCAT(p.ancestors, ',', p.id, ',', d.id, '%')
  AND (
    CHAR_LENGTH(g.ancestors) = CHAR_LENGTH(CONCAT(p.ancestors, ',', p.id, ',', d.id))
    OR SUBSTRING(g.ancestors, CHAR_LENGTH(CONCAT(p.ancestors, ',', p.id, ',', d.id)) + 1, 1) = ','
  );
