-- ============================================================
-- V39: 权限体系 P0——超管字段化（user_type/PLATFORM）+ 角色类型字段
-- 方案：docs/权限体系落地方案_V2.1_含域.md §6（V{n+1}__platform_user_and_role_type.sql）
-- 幂等：加字段用 @col_exists 判断；UPDATE 带前置条件（重复执行无副作用）
-- 注意：存量明文密码 BCrypt 化不在此脚本执行（BCrypt 需 Java 运算），
--       由后端启动迁移（PasswordMigrator）完成，本脚本只管结构。
-- ============================================================

-- 1. sys_user + user_type（NORMAL 普通 / PLATFORM 平台超管）
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user' AND COLUMN_NAME = 'user_type');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_user` ADD COLUMN `user_type` VARCHAR(20) NOT NULL DEFAULT ''NORMAL'' COMMENT ''用户类型：NORMAL 普通 / PLATFORM 平台超管'' AFTER `email`',
  'SELECT ''sys_user.user_type already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. sys_role + type（SYSTEM 系统内置 / CUSTOM 业务角色）
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_role' AND COLUMN_NAME = 'type');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_role` ADD COLUMN `type` VARCHAR(20) NOT NULL DEFAULT ''CUSTOM'' COMMENT ''角色类型：SYSTEM 系统内置 / CUSTOM 业务角色'' AFTER `remark`',
  'SELECT ''sys_role.type already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. sys_role + parent_id（P3 角色继承，本版建而不用）
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_role' AND COLUMN_NAME = 'parent_id');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_role` ADD COLUMN `parent_id` BIGINT NULL DEFAULT NULL COMMENT ''父角色ID（P3 继承用）'' AFTER `type`',
  'SELECT ''sys_role.parent_id already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. sys_role + can_delegate
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_role' AND COLUMN_NAME = 'can_delegate');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `sys_role` ADD COLUMN `can_delegate` TINYINT NOT NULL DEFAULT 0 COMMENT ''是否可委托授权：0 否 / 1 是'' AFTER `parent_id`',
  'SELECT ''sys_role.can_delegate already exists''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. admin 用户置 PLATFORM（仅 NORMAL 状态可升级，重复执行无副作用）
UPDATE sys_user SET user_type = 'PLATFORM'
WHERE username = 'admin' AND user_type = 'NORMAL';

-- 6. ROLE_ADMIN 角色置 SYSTEM 类型（判定逻辑将不再依赖角色编码）
UPDATE sys_role SET type = 'SYSTEM'
WHERE role_code = 'ROLE_ADMIN' AND type = 'CUSTOM';
