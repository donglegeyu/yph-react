-- ============================================================
-- V8: appr_business_binding 新增 entry_path（发起审批入口页跳转路径）
-- 并回填已有绑定的入口路径，保证入口卡片页可直接跳转
-- 幂等：加字段用 information_schema 判断；回填用 WHERE 值不同才更新
-- ============================================================

-- ---------- 1. 加字段 ----------
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'appr_business_binding'
    AND COLUMN_NAME = 'entry_path'
);

SET @ddl = IF(@col_exists = 0,
  'ALTER TABLE appr_business_binding ADD COLUMN entry_path VARCHAR(200) NULL COMMENT ''发起审批入口页跳转路径（前端路由，如 /craftsman-search）'' AFTER remark',
  'SELECT 1');

PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- 2. 回填已知业务类型的入口路径 ----------
UPDATE appr_business_binding
SET entry_path = '/craftsman-search'
WHERE business_type = 'craftsman_application'
  AND (entry_path IS NULL OR entry_path = '');

UPDATE appr_business_binding
SET entry_path = '/profile/permission-apply'
WHERE business_type = 'permission_application'
  AND (entry_path IS NULL OR entry_path = '');
