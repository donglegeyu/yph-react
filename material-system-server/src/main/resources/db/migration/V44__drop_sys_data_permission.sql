-- V44: 处置 sys_data_permission（方案 V2.1 §14 D10 决策）
-- 2026-11-19 执行前核查：该表 0 行（空表 → DROP；若非空应先转 sys_data_rule）
-- 原表语义（userId+domainId+menuKey）已废弃，由 sys_data_rule（V46）承接

DROP TABLE IF EXISTS sys_data_permission;
