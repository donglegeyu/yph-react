-- ============================================================
-- V70__purchase_application.sql
-- 常规采购申请三张表：主表 + 明细子表 + 附件子表
-- 业务流程：新增采购申请先保存草稿 → 提交发起审批 → 审批通过只改状态（不生成下游单据）
-- 状态机：draft/pending/approved/rejected/cancelled
-- 幂等：CREATE TABLE IF NOT EXISTS，可安全重跑
-- ============================================================

-- 1. 采购申请主表
CREATE TABLE IF NOT EXISTS `purchase_application` (
  `id`                  BIGINT        NOT NULL AUTO_INCREMENT COMMENT '主键',
  `application_no`      VARCHAR(32)   NOT NULL COMMENT '申请单号 CG + yyyyMMdd + 4位流水',
  `status`              VARCHAR(16)   NOT NULL DEFAULT 'draft' COMMENT '状态 draft/pending/approved/rejected/cancelled',
  `name`                VARCHAR(128)  DEFAULT NULL COMMENT '采购申请名称',
  `company_id`          BIGINT        DEFAULT NULL COMMENT '项目所属公司 ID（组织管理）',
  `company_name`        VARCHAR(128)  DEFAULT NULL COMMENT '项目所属公司（冗余，列表展示）',
  `department_id`       BIGINT        DEFAULT NULL COMMENT '项目所属部门 ID（组织管理公司下本部）',
  `department_name`     VARCHAR(128)  DEFAULT NULL COMMENT '项目所属部门（冗余）',
  `purchase_mode`       VARCHAR(32)   DEFAULT NULL COMMENT '采购模式',
  `expect_date`         DATE          DEFAULT NULL COMMENT '期望交付时间',
  `budget_type`         VARCHAR(16)   DEFAULT NULL COMMENT '预算类型 in/out',
  `budget_amount`       DECIMAL(18,2) DEFAULT NULL COMMENT '预算金额',
  `contact_person`      VARCHAR(64)   DEFAULT NULL COMMENT '需求联系人',
  `contact_phone`       VARCHAR(30)   DEFAULT NULL COMMENT '联系电话',
  `purchase_form`       VARCHAR(16)   DEFAULT NULL COMMENT '采购形式 self自采/central集采',
  `receive_address`     VARCHAR(255)  DEFAULT NULL COMMENT '收货地址（省/市/区级联）',
  `detail_address`      VARCHAR(255)  DEFAULT NULL COMMENT '详细地址',
  `purchase_type`       VARCHAR(64)   DEFAULT NULL COMMENT '采购类型',
  `engineering_ratio`   VARCHAR(16)   DEFAULT NULL COMMENT '工程类占比(%)',
  `remark`              VARCHAR(500)  DEFAULT NULL COMMENT '业务备注',
  `apply_remark`        VARCHAR(500)  DEFAULT NULL COMMENT '申请信息备注（审批备注）',
  `applicant`           VARCHAR(64)   DEFAULT NULL COMMENT '申请人',
  `applicant_account`   VARCHAR(64)   DEFAULT NULL COMMENT '申请人账号',
  `applicant_user_id`   BIGINT        DEFAULT NULL COMMENT '申请人系统用户 ID（提交时写入，结果通知收件人）',
  `apply_time`          DATE          DEFAULT NULL COMMENT '申请日期',
  `approval_instance_id` VARCHAR(64)  DEFAULT NULL COMMENT '审批实例 ID，撤回联动与回调对账用',
  `reject_reason`       VARCHAR(500)  DEFAULT NULL COMMENT '驳回原因',
  `last_modified_by`    VARCHAR(64)   DEFAULT NULL COMMENT '最后修改人',
  `last_modified_by_account` VARCHAR(64) DEFAULT NULL COMMENT '最后修改人账号',
  `create_time`         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time`         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted`             TINYINT       NOT NULL DEFAULT 0 COMMENT '逻辑删除 0未删 1已删',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_app_no_del` (`application_no`, `deleted`),
  KEY `idx_status` (`status`),
  KEY `idx_name` (`name`),
  KEY `idx_company` (`company_id`),
  KEY `idx_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='常规采购申请单';

-- 2. 采购明细子表（随主表整存整取：编辑时删旧插新，物理删除）
CREATE TABLE IF NOT EXISTS `purchase_application_detail` (
  `id`             BIGINT        NOT NULL AUTO_INCREMENT COMMENT '主键',
  `application_id` BIGINT        NOT NULL COMMENT '采购申请主表 ID',
  `goods_code`     VARCHAR(64)   DEFAULT NULL COMMENT '商品编码',
  `goods_name`     VARCHAR(128)  DEFAULT NULL COMMENT '采购商品名称',
  `category`       VARCHAR(64)   DEFAULT NULL COMMENT '品类',
  `spec`           VARCHAR(255)  DEFAULT NULL COMMENT '规格/型号/参数',
  `quantity`       DECIMAL(18,2) DEFAULT NULL COMMENT '采购数量',
  `sort`           INT           NOT NULL DEFAULT 0 COMMENT '行序号',
  `create_time`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_application_id` (`application_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='常规采购申请明细';

-- 3. 采购附件子表（随主表整存整取，物理删除）
CREATE TABLE IF NOT EXISTS `purchase_application_attachment` (
  `id`             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
  `application_id` BIGINT       NOT NULL COMMENT '采购申请主表 ID',
  `name`           VARCHAR(255) DEFAULT NULL COMMENT '附件名称',
  `url`            VARCHAR(500) DEFAULT NULL COMMENT '附件地址',
  `upload_time`    DATETIME     DEFAULT NULL COMMENT '上传时间',
  `sort`           INT          NOT NULL DEFAULT 0 COMMENT '行序号',
  `create_time`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_application_id` (`application_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='常规采购申请附件';
