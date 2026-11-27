-- V71: 新增「总部总经理」角色（ROLE_HQ_GM），挂陈国华(u_zong_zj)
-- 背景：采购权责手册集采链终审会审为「总部采购分管领导/总部总经理」，
-- 若沿用 ROLE_GM，沿部门链解析时第一个命中的是专业公司总经理，语义错误，
-- 故拆分独立角色挂集团总经理。专业公司/省公司总经理仍用 ROLE_GM。
-- 幂等：角色与挂载均防重复，可重复执行。

SET @role_id = (SELECT id FROM sys_role WHERE role_code = 'ROLE_HQ_GM' AND deleted = 0 LIMIT 1);

INSERT INTO sys_role (role_name, role_code, data_scope, sort_order, status, remark, type, can_delegate, deleted)
SELECT '总部总经理', 'ROLE_HQ_GM', 1, 21, 1, '采购权责手册：总部（集团）总经理，与专业公司/省公司总经理 ROLE_GM 区分', 'CUSTOM', 0, 0
FROM DUAL
WHERE @role_id IS NULL;

SET @role_id = (SELECT id FROM sys_role WHERE role_code = 'ROLE_HQ_GM' AND deleted = 0 LIMIT 1);

SET @uid = (SELECT id FROM sys_user WHERE username = 'u_zong_zj' AND deleted = 0 LIMIT 1);

INSERT INTO sys_user_role (user_id, role_id)
SELECT @uid, @role_id FROM DUAL
WHERE @uid IS NOT NULL AND @role_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM sys_user_role ur WHERE ur.user_id = @uid AND ur.role_id = @role_id);
