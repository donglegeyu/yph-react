-- ============================================================
-- V40: 权限体系 P1——权限点表（PAGE/API）+ 从 nav_menu 只读生成种子
-- 方案：docs/权限体系落地方案_V2.1_含域.md §6（V{n+2}__create_sys_permission.sql）、§4.4
-- 编码规范：PAGE = page:{menu_key}；API = api:{menu_key}:{action}
--          action ∈ create/update/delete/export（list/view 读操作 V1 不控）
-- 幂等：CREATE TABLE IF NOT EXISTS；种子 INSERT ... WHERE NOT EXISTS
-- 只读 nav_menu：不改菜单任何数据；新菜单后续可由定时同步或重放本段补充
-- ============================================================

-- 1. 权限点表
CREATE TABLE IF NOT EXISTS `sys_permission` (
  `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  `code` VARCHAR(128) NOT NULL COMMENT '权限码：page:{menu_key} / api:{menu_key}:{action}',
  `type` VARCHAR(16) NOT NULL COMMENT '类型：PAGE 页面入口 / API 接口操作',
  `parent_id` BIGINT NULL DEFAULT NULL COMMENT '父权限点（API 挂在所属 PAGE 下）',
  `menu_path` VARCHAR(255) NULL DEFAULT NULL COMMENT '菜单路径快照（来源 nav_menu.path）',
  `source_id` BIGINT NULL DEFAULT NULL COMMENT '来源 nav_menu.id（只读回链）',
  `label` VARCHAR(128) NULL DEFAULT NULL COMMENT '显示名',
  `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted` TINYINT NOT NULL DEFAULT 0 COMMENT '逻辑删除：0 否 / 1 是',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`),
  KEY `idx_source_id` (`source_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci COMMENT = '权限点表（从 nav_menu 只读生成 PAGE/API 种子）';

-- 2. PAGE 种子：C 类菜单（可进入页面）→ page:{key}
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('page:', m.`key`), 'PAGE', NULL, m.path, m.id, m.label
FROM nav_menu m
WHERE m.`key` IS NOT NULL AND m.`key` != ''
  AND m.menu_category = 'C'
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('page:', m.`key`)
  );

-- 3. API 种子：C 类菜单标准写动作 → api:{key}:{action}，挂在对应 PAGE 下
-- 3.1 create（新增）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':create'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-新增')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IS NOT NULL AND m.`key` != ''
  AND m.menu_category = 'C' AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':create')
  );

-- 3.2 update（编辑）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':update'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-编辑')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IS NOT NULL AND m.`key` != ''
  AND m.menu_category = 'C' AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':update')
  );

-- 3.3 delete（删除）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':delete'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-删除')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IS NOT NULL AND m.`key` != ''
  AND m.menu_category = 'C' AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':delete')
  );

-- 3.4 export（导出）
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':export'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-导出')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IS NOT NULL AND m.`key` != ''
  AND m.menu_category = 'C' AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':export')
  );
