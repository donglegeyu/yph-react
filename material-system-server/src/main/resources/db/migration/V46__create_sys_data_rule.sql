-- V46: 数据权限例外规则表 sys_data_rule（方案 V2.1 §5.2/§9）
-- 仅存 HIGH/LOW 两层例外；MAIN 层 = sys_role.data_scope 不建行，直接引用计算
-- subject 隐含为 role_id（规则挂角色）；domain_id 支持跨域授权与域内例外

CREATE TABLE IF NOT EXISTS sys_data_rule (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT NOT NULL COMMENT '角色ID（规则主体）',
  domain_id BIGINT NULL COMMENT '域ID：NULL=全域适用；跨域授权/域内例外均用此列',
  tier VARCHAR(10) NOT NULL DEFAULT 'LOW' COMMENT '层级：HIGH / LOW（MAIN 层不建行）',
  action VARCHAR(20) NOT NULL DEFAULT 'ALL' COMMENT '动作：ALL/list/create/update/delete/export/approve/view',
  effect VARCHAR(10) NOT NULL DEFAULT 'ALLOW' COMMENT '效果：ALLOW / DENY',
  object_type VARCHAR(30) NOT NULL DEFAULT 'ALL' COMMENT '客体类型：ALL 全部 / TABLE 指定表',
  object_value VARCHAR(64) NULL COMMENT '客体值：TABLE 时为表名',
  conditions JSON NULL COMMENT '条件JSON：如 {"domain_id_in":[1,2]} / {"dept_id_in":[3,5]} / {"create_by_eq":4}',
  enabled TINYINT NOT NULL DEFAULT 1 COMMENT '是否生效：0 否 / 1 是',
  remark VARCHAR(255) NULL COMMENT '备注',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted TINYINT NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 正常 / 1 已删除',
  KEY idx_rule_role_domain (role_id, domain_id, tier, enabled)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '数据权限例外规则（HIGH/LOW，P2）';
