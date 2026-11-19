package com.material.server.service;

import com.material.server.auth.UserContext;
import net.sf.jsqlparser.expression.Expression;

import java.util.List;

/**
 * 数据范围解析服务（P2，方案 V2.1 §5）。
 *
 * MAIN 主规则 = sys_role.data_scope（多角色取最大范围）+ 写死的域边界；
 * HIGH/LOW 例外规则（sys_data_rule）随预演器批次接入。
 *
 * 行条件为 SQL 片段（jsqlparser Expression），由 DataRowPermissionHandler 注入 SELECT 查询。
 * NULL 归属列视为"未归属"（D13 渐进启用）：存量行不回填，条件写成 col = x OR col IS NULL。
 */
public interface DataScopeService {

    /** 生成指定表的行条件 SQL 片段；无可注入条件（全量范围/无域上下文）返回 null */
    Expression buildRowCondition(UserContext.JwtUser user, String tableName);

    /** 主规则解析：多角色取最大 data_scope（1全部 > 4本部门及以下 > 3本部门 > 2自定义 > 5仅本人） */
    int resolveMainDataScope(Long userId);

    /** 本部门及以下（含自身）部门ID集合（ancestors 前缀匹配） */
    List<Long> resolveDeptIdsWithChildren(Long deptId);
}
