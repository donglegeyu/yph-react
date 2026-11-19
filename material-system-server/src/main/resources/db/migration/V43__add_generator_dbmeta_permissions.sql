-- V43: 补齐开发工具菜单（page-generator / db-meta）的权限点
-- 背景：这两个菜单 menu_category 为 NULL（早期手工创建），V40 仅对 C 类菜单派生权限点，
--       导致额度轨（角色勾菜单 → source_id 派生）无法为其授权，接口标注 @RequirePerm 后普通角色无法访问。
-- 口径与 V40 完全一致：PAGE 权限点 + api:{key}:{action} 四件套（parent 挂 PAGE），NOT EXISTS 幂等。
-- 不修改 nav_menu 数据（遵守「不覆盖用户菜单配置」规则）。

-- 1. PAGE 权限点
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('page:', m.`key`), 'PAGE', NULL, m.path, m.id, m.label
FROM nav_menu m
WHERE m.`key` IN ('page-generator', 'db-meta')
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('page:', m.`key`)
  );

-- 2. API 四件套：create / update / delete / export，挂在对应 PAGE 下
INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':create'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-新增')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IN ('page-generator', 'db-meta')
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':create')
  );

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':update'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-编辑')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IN ('page-generator', 'db-meta')
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':update')
  );

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':delete'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-删除')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IN ('page-generator', 'db-meta')
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':delete')
  );

INSERT INTO sys_permission (code, type, parent_id, menu_path, source_id, label)
SELECT CONCAT('api:', m.`key`, ':export'), 'API', pg.id, m.path, m.id, CONCAT(m.label, '-导出')
FROM nav_menu m
JOIN sys_permission pg ON pg.code = CONCAT('page:', m.`key`) AND pg.type = 'PAGE'
WHERE m.`key` IN ('page-generator', 'db-meta')
  AND m.deleted = 0
  AND NOT EXISTS (
    SELECT 1 FROM sys_permission p
    WHERE p.code = CONCAT('api:', m.`key`, ':export')
  );
