-- appr_process_design 增加发布时间列（发布成功时写入，详情页信息卡片展示）
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'appr_process_design' AND COLUMN_NAME = 'publish_time');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE appr_process_design ADD COLUMN publish_time DATETIME NULL COMMENT ''最近一次发布成功的时间，从未发布为 NULL'' AFTER published_version',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
