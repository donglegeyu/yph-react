-- V10: 发起审批卡片直达「审批编辑页」
-- V8/V9 回填的路径指向业务列表页，用户要求点击卡片直接进入填写并提交申请的编辑页：
--   工匠申请编辑页：/craftsman-application/create（CraftsmanForm 表单页）
--   权限申请：/approval/my-apply?apply=1（MyApply 页进入即自动打开申请弹窗）
-- 幂等：仅更新仍为旧值（列表页路径）的行，不覆盖用户手动修改的其他值
UPDATE appr_business_binding
SET entry_path = '/craftsman-application/create'
WHERE business_type = 'craftsman_application'
  AND (entry_path IS NULL OR entry_path = '' OR entry_path = '/craftsman-search');

UPDATE appr_business_binding
SET entry_path = '/approval/my-apply?apply=1'
WHERE business_type = 'permission_application'
  AND (entry_path IS NULL OR entry_path = '' OR entry_path = '/approval/my-apply');
