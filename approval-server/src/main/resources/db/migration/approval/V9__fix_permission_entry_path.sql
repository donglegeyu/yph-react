-- V9: 修正权限申请的发起入口路径
-- V8 回填值 /profile/permission-apply 与实际前端路由不符，
-- 权限申请业务页面实际路由为 /approval/my-apply（MyApply.tsx）
-- 幂等：仅更新仍为旧值 /profile/permission-apply 的行，不覆盖用户手动修改
UPDATE appr_business_binding
SET entry_path = '/approval/my-apply'
WHERE business_type = 'permission_application'
  AND (entry_path IS NULL OR entry_path = '' OR entry_path = '/profile/permission-apply');
