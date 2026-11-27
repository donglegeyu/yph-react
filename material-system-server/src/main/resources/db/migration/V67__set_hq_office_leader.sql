-- 壹品慧总经办负责人设为孙总经理（ceo 账号）
-- 背景：审批流「直属主管/连续多级主管」沿 部门→本部→公司 向上找 leader_user_id，
--       总经办是壹品慧组织链顶部的管理机构，需有负责人兜底。
-- 幂等：仅当 leader_user_id 为空时回填，不覆盖用户手动设置的负责人。

UPDATE sys_dept d
JOIN sys_user u ON u.username = 'ceo' AND u.deleted = 0
SET d.leader_user_id = u.id
WHERE d.dept_code = 'yph_hq_self'
  AND d.deleted = 0
  AND d.leader_user_id IS NULL;
