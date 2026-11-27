-- 工匠申请单增加备注字段（表单「申请信息」区的备注随申请单落库）
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'craftsman_application'
    AND COLUMN_NAME = 'remark'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE craftsman_application ADD COLUMN remark VARCHAR(500) NULL COMMENT ''备注'' AFTER reject_reason',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
