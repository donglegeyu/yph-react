-- appr_business_link 增加申请人部门名称列（发起审批时由业务方传入并落库，用于待办列表展示）
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'appr_business_link' AND COLUMN_NAME = 'applicant_dept_name');
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE appr_business_link ADD COLUMN applicant_dept_name VARCHAR(64) NULL COMMENT ''申请人部门名称'' AFTER applicant_dept_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
