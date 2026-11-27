-- V11：权限申请改名「域申请」——审批绑定中文名同步（发起审批卡片页、流程列表展示用）
-- 幂等：仅在旧值仍为「权限申请」时更新
UPDATE appr_business_binding
SET business_name = '域申请'
WHERE business_type = 'permission_application'
  AND business_name = '权限申请';
