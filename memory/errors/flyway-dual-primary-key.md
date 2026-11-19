# Flyway 建表脚本双主键坑（MySQL 1068）

> Last updated: 2026-11-19

## 现象

Flyway 迁移失败，后端启动健康检查超时循环重启。手动重放 SQL 报错：

```
Error 1068: Multiple primary key defined
```

## 根因

MySQL 建表语句中**主键只能定义一次**。以下写法同时存在会报 1068：

```sql
CREATE TABLE IF NOT EXISTS sys_grant (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,   -- 内联主键 ✅
    ...
    PRIMARY KEY (id)                        -- 表级主键 ❌ 重复定义
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
```

## 正确写法

二选一：

```sql
-- 写法 A：内联（推荐，本项目 V45/V46 修复后采用）
id BIGINT AUTO_INCREMENT PRIMARY KEY,

-- 写法 B：表级
id BIGINT AUTO_INCREMENT,
...,
PRIMARY KEY (id)
```

## 修复闭环（已执行过的失败迁移）

1. Edit 修正迁移脚本（删掉表级 PK 行）
2. 清理失败记录（等价 flyway repair）：
   ```sql
   DELETE FROM flyway_schema_history WHERE version='45' AND success=0;
   ```
3. **必须重建镜像**（`./restart-safe.sh`）——`docker start` 旧容器无效，容器内 jar 还是旧镜像
4. 健康检查通过后验证：`SELECT version, success FROM flyway_schema_history ORDER BY version;`

## 关联

- 事故脚本：V45__create_sys_grant.sql、V46__create_sys_data_rule.sql（均用写法 A 修复）
- 相关：[flyway-version-conflict.md](./flyway-version-conflict.md)、[flyway-table-collation-mismatch.md](./flyway-table-collation-mismatch.md)
