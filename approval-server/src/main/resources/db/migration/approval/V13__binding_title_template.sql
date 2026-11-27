-- ============================================================
-- V13: 业务流程绑定表加「申请标题模板」列
-- 背景：申请标题可配置（业务流程配置页），业务提交时审批侧按模板自动生成申请标题。
-- 变量：{业务名称}{申请人}{业务编号}{发起日期} 及 {表单字段名}；NULL=沿用业务传入标题（回归现状）。
-- 幂等：information_schema 判断列存在与否，存在则跳过。
-- ============================================================
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'appr_business_binding'
    AND COLUMN_NAME = 'title_template'
);
SET @ddl = IF(@col_exists = 0,
  'ALTER TABLE appr_business_binding ADD COLUMN title_template VARCHAR(255) NULL COMMENT ''申请标题模板，NULL=沿用业务传入标题'' AFTER entry_path',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
