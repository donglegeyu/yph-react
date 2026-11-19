-- V47: 核心业务表补数据归属列（方案 V2.1 §5.4 行条件注入 + §14 D13 渐进补列）
-- 首批注入白名单表：material_application / construction_application（D010 决策，mock 表模块延后）
-- 存量行不回填（保持 NULL）；行条件注入对 NULL 归属列跳过该条件，存量可见性零影响
-- 新增数据由后端 MetaObjectHandler 自动填充

-- ========== material_application ==========
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_application' AND COLUMN_NAME = 'domain_id');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE material_application ADD COLUMN domain_id BIGINT NULL COMMENT ''数据归属域ID（行条件注入域边界）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_application' AND COLUMN_NAME = 'dept_id');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE material_application ADD COLUMN dept_id BIGINT NULL COMMENT ''数据归属部门ID（data_scope 行条件）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_application' AND COLUMN_NAME = 'create_by');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE material_application ADD COLUMN create_by BIGINT NULL COMMENT ''创建人用户ID（仅本人行条件）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_application' AND INDEX_NAME = 'idx_ma_ownership');
SET @sql = IF(@idx_exists = 0,
  'ALTER TABLE material_application ADD INDEX idx_ma_ownership (domain_id, dept_id, create_by)',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ========== construction_application ==========
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'construction_application' AND COLUMN_NAME = 'domain_id');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE construction_application ADD COLUMN domain_id BIGINT NULL COMMENT ''数据归属域ID（行条件注入域边界）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'construction_application' AND COLUMN_NAME = 'dept_id');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE construction_application ADD COLUMN dept_id BIGINT NULL COMMENT ''数据归属部门ID（data_scope 行条件）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'construction_application' AND COLUMN_NAME = 'create_by');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE construction_application ADD COLUMN create_by BIGINT NULL COMMENT ''创建人用户ID（仅本人行条件）''',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'construction_application' AND INDEX_NAME = 'idx_ca_ownership');
SET @sql = IF(@idx_exists = 0,
  'ALTER TABLE construction_application ADD INDEX idx_ca_ownership (domain_id, dept_id, create_by)',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
