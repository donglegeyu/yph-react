-- V42: 审计日志表（V2.1 §8.2：V1 落两类——授权变更日志 + 登录日志；域陈列配置变更纳入授权变更日志）
-- 留存 ≥180 天；决策日志随规则引擎 P2 落地

CREATE TABLE IF NOT EXISTS sys_audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  category VARCHAR(32) NOT NULL COMMENT '类别：AUTH_LOGIN-登录 / AUTHZ_CHANGE-授权变更 / DOMAIN_CONFIG-域陈列变更 / SENSITIVE_OP-敏感操作',
  operator_id BIGINT NULL COMMENT '操作人ID（登录失败且用户不存在时为空）',
  operator_name VARCHAR(64) NULL COMMENT '操作人账号',
  domain_id BIGINT NULL COMMENT '关联域ID（域陈列变更/按域操作时记录）',
  target VARCHAR(255) NULL COMMENT '操作对象标识，如 user:zhangsan / role:admin / domain:supply-chain:menus',
  detail JSON NULL COMMENT '变更详情（JSON）',
  ip VARCHAR(64) NULL COMMENT '操作来源IP',
  result VARCHAR(16) NULL COMMENT '结果：SUCCESS / FAIL',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '记录时间',
  KEY idx_audit_cat_domain_created (category, domain_id, created_at),
  KEY idx_audit_operator_created (operator_id, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '审计日志（V2.1：授权变更+登录，留存≥180天）';
