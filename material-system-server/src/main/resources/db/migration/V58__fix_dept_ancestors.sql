-- ============================================================
-- V58: 修正 V56 新建部门的 ancestors 链
--
-- 问题：V56 中单条 UPDATE ... JOIN 自连接在 MySQL 里读取的是语句
--       开始时的快照，多层树（总公司→专业公司→下属公司→部门）一遍
--       无法收敛，深层节点 ancestors 变成 ',15' 这类残缺链。
-- 修复：对 14 个新建部门重复执行同一收敛语句（ancestors = 父链 + 父id），
--       第 2 遍起全部收敛为完整链，如 '0,1,11,15'。
-- 幂等：重复执行结果唯一，可安全重跑。
-- ============================================================

-- 第 1 遍（修正公司级子节点的父链）
UPDATE sys_dept c
JOIN sys_dept p ON c.parent_id = p.id AND p.deleted = 0
SET c.ancestors = CONCAT(p.ancestors, ',', p.id)
WHERE c.dept_code IN ('yph_hq_finance', 'yph_hq_procurement', 'yph_hq_category',
                      'yph_pro', 'yph_pro_finance', 'yph_pro_purchase', 'yph_pro_bp',
                      'yph_pro_sub', 'yph_pro_sub_finance',
                      'yph_province', 'yph_province_finance', 'yph_province_bp',
                      'yph_sub', 'yph_sub_finance')
  AND c.deleted = 0;

-- 第 2 遍（依赖第 1 遍修正后的父链，深层节点收敛）
UPDATE sys_dept c
JOIN sys_dept p ON c.parent_id = p.id AND p.deleted = 0
SET c.ancestors = CONCAT(p.ancestors, ',', p.id)
WHERE c.dept_code IN ('yph_hq_finance', 'yph_hq_procurement', 'yph_hq_category',
                      'yph_pro', 'yph_pro_finance', 'yph_pro_purchase', 'yph_pro_bp',
                      'yph_pro_sub', 'yph_pro_sub_finance',
                      'yph_province', 'yph_province_finance', 'yph_province_bp',
                      'yph_sub', 'yph_sub_finance')
  AND c.deleted = 0;

-- 第 3 遍（保险，幂等收敛）
UPDATE sys_dept c
JOIN sys_dept p ON c.parent_id = p.id AND p.deleted = 0
SET c.ancestors = CONCAT(p.ancestors, ',', p.id)
WHERE c.dept_code IN ('yph_hq_finance', 'yph_hq_procurement', 'yph_hq_category',
                      'yph_pro', 'yph_pro_finance', 'yph_pro_purchase', 'yph_pro_bp',
                      'yph_pro_sub', 'yph_pro_sub_finance',
                      'yph_province', 'yph_province_finance', 'yph_province_bp',
                      'yph_sub', 'yph_sub_finance')
  AND c.deleted = 0;

SELECT 'V58 ancestors fixed' AS msg;
