-- V45: 授权主体泛化表 sys_grant（方案 V2.1 §4.3/§7/§9，从 P3 提前到 P2）
-- 价值：部门挂角色一条搞定且随组织调整自动继承
-- 过渡期约定：sys_user_role 继续生效（用户直挂走旧表），sys_grant 只挂 DEPT/GROUP；
-- principal_type=USER 预留（P3 用户组落地前不使用，USER 直挂仍走 sys_user_role）

CREATE TABLE IF NOT EXISTS sys_grant (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  principal_type VARCHAR(20) NOT NULL COMMENT '主体类型：DEPT 部门 / GROUP 用户组(P3 预留) / USER 预留不用',
  principal_id BIGINT NOT NULL COMMENT '主体ID（部门ID/组ID）',
  role_id BIGINT NOT NULL COMMENT '角色ID',
  enabled TINYINT NOT NULL DEFAULT 1 COMMENT '是否生效：0 否 / 1 是',
  remark VARCHAR(255) NULL COMMENT '备注',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted TINYINT NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 正常 / 1 已删除',
  UNIQUE KEY uk_grant_principal_role (principal_type, principal_id, role_id),
  KEY idx_grant_role (role_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '授权主体泛化（部门/组挂角色，P2）';
