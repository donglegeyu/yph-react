-- V48: 临时授权字段（方案 V2.1 §14 决策#5：临时授权开启但 P3 生效，最长 30 天）
-- sys_user_domain 增加 granted_at/expire_at；expire_at 为 NULL 表示永久授权（存量行为永久，零影响）
-- 到期回收由 TempGrantRecycleJob 每日 0:10 执行

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user_domain' AND COLUMN_NAME = 'granted_at');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE sys_user_domain ADD COLUMN granted_at DATETIME NULL COMMENT ''授权时间（P3 临时授权：申请通过/分配生效时间）'' AFTER create_time',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user_domain' AND COLUMN_NAME = 'expire_at');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE sys_user_domain ADD COLUMN expire_at DATETIME NULL COMMENT ''到期时间（NULL=永久；P3 临时授权最长 30 天，到期自动回收）'' AFTER granted_at',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
