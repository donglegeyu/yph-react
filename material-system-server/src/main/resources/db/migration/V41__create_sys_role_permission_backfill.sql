-- ============================================================
-- V41: 权限体系 P1——角色-权限点表 + 额度轨推导回填
-- 方案：docs/权限体系落地方案_V2.1_含域.md §6（V{n+3}__create_sys_role_permission_backfill.sql）、§4.4
-- 语义：角色勾了菜单额度（sys_role_menu）⇒ 自动视为拥有该菜单下全部 PAGE/API 权限点
-- 幂等：CREATE TABLE IF NOT EXISTS；回填 INSERT ... WHERE NOT EXISTS
-- 说明：运行时权限解析（PermissionService）以「额度轨实时推导 ∪ 本表显式授权」取并集，
--       本表回填是快照存量 + 未来权限点粒度授权的载体
-- ============================================================

-- 1. 角色-权限点表（功能操作轨，与菜单额度轨分离）
CREATE TABLE IF NOT EXISTS `sys_role_permission` (
  `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  `role_id` BIGINT NOT NULL COMMENT '角色ID（sys_role.id）',
  `permission_id` BIGINT NOT NULL COMMENT '权限点ID（sys_permission.id）',
  `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_perm` (`role_id`, `permission_id`),
  KEY `idx_role_id` (`role_id`),
  KEY `idx_permission_id` (`permission_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '角色-权限点关联表（功能操作轨）';

-- 2. 推导回填：额度（role×menu）⇒ 该菜单全部权限点（PAGE + API）
INSERT INTO sys_role_permission (role_id, permission_id)
SELECT DISTINCT rm.role_id, p.id
FROM sys_role_menu rm
JOIN sys_permission p ON p.source_id = rm.menu_id AND p.deleted = 0
WHERE NOT EXISTS (
  SELECT 1 FROM sys_role_permission rp
  WHERE rp.role_id = rm.role_id AND rp.permission_id = p.id
);
