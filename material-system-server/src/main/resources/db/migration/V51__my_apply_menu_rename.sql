-- V51:「我的申请」菜单更名为「域申请管理-测试」（用户决策 2026-11-20）
-- 背景：域权限自助申请在当前框架下业务意义有限——左侧菜单按权限过滤，
--       用户看不到未授权的域，不知道有哪些域可申请，自助申请缺乏真实场景。
--       降级为测试入口；进度查询由「我发起的」(/approval/mine) 承担。
-- 幂等口径：仅 WHERE label = 旧值 时更新，不覆盖管理员后续的自定义名称。

-- 1. 菜单名称
UPDATE nav_menu SET label = '域申请管理-测试'
WHERE `key` = 'my-apply' AND deleted = 0 AND label = '我的申请';

-- 2. 权限点 label 同步（仅精确匹配 V50 写入的旧值）
UPDATE sys_permission SET label = '域申请管理-测试'
WHERE code = 'page:my-apply' AND label = '我的申请';

UPDATE sys_permission SET label = '域申请管理-测试-提交'
WHERE code = 'api:my-apply:create' AND label = '我的申请-提交';

UPDATE sys_permission SET label = '域申请管理-测试-撤销'
WHERE code = 'api:my-apply:cancel' AND label = '我的申请-撤销';
