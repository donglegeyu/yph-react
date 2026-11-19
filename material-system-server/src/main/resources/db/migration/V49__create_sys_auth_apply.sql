-- V49: 权限自助申请表（方案 V2.1 §7「员工自助申请：审批后自动授权」，P3 落地）
-- 提交后走 approval-server 审批流（businessType=permission_application），
-- 终态回调自动授权：approved → 写 sys_user_domain（临时授权记 expire_at，≤30 天）

CREATE TABLE IF NOT EXISTS sys_auth_apply (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  applicant_id BIGINT NOT NULL COMMENT '申请人用户ID',
  applicant_name VARCHAR(64) NOT NULL COMMENT '申请人账号（冗余展示）',
  apply_type VARCHAR(30) NOT NULL DEFAULT 'DOMAIN_ACCESS' COMMENT '申请类型：DOMAIN_ACCESS 进域申请 / ROLE_GRANT 角色申请（P3 预留未启用）',
  target_id BIGINT NOT NULL COMMENT '目标ID（当前仅域ID）',
  target_name VARCHAR(64) NULL COMMENT '目标名称（冗余展示）',
  reason VARCHAR(500) NULL COMMENT '申请理由',
  temp_days INT NULL COMMENT '临时授权天数：NULL=永久，1-30=临时（到期自动回收）',
  status VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '状态：pending 待审批 / approved 已通过 / rejected 已拒绝 / cancelled 已撤销',
  approval_instance_id VARCHAR(64) NULL COMMENT '审批流实例ID（appr_business_link.process_instance_id）',
  reject_comment VARCHAR(500) NULL COMMENT '审批意见（拒绝原因）',
  grant_time DATETIME NULL COMMENT '授权落库时间',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  KEY idx_apply_applicant (applicant_id),
  KEY idx_apply_status (status),
  KEY idx_apply_target (apply_type, target_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '权限自助申请（P3：审批通过后自动授权）';
