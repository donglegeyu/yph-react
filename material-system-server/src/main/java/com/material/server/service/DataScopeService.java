package com.material.server.service;

import com.material.server.auth.UserContext;
import net.sf.jsqlparser.expression.Expression;

import java.util.List;

/**
 * 数据范围解析服务（P2）。
 *
 * 行条件组合顺序：域边界（写死）AND MAIN 层（data_scope）AND/例外规则（sys_data_rule）。
 * 例外规则语义：effect=ALLOW 放宽（final OR 规则条件）、effect=DENY 收紧（final AND NOT 规则条件）。
 */
public interface DataScopeService {

    /**
     * 构建目标表的行级过滤条件（运行时注入入口）。
     *
     * @param user      当前登录用户（含 X-Domain-Id 解析出的当前域）
     * @param tableName 物理表名（白名单内）
     * @return null 表示该用户对该表全量可见（PLATFORM 直通 / scope=1 且无域边界）；非 null 由拦截器拼进 WHERE
     */
    Expression buildRowCondition(UserContext.JwtUser user, String tableName);

    /**
     * 数据权限预演：按指定用户模拟行条件注入，返回角色解析、data_scope、
     * 命中的例外规则、最终条件 SQL 与可见行数统计（权限查询页数据预演标签）。
     *
     * @param userId   目标用户
     * @param deptId   目标用户部门（预演上下文）
     * @param domainId 模拟的当前域（null 表示无域上下文，不启用域边界）
     * @param tableName 物理表名（白名单内）
     */
    DataPreview preview(Long userId, Long deptId, Long domainId, String tableName);

    /** 解析用户部门及子部门 id 集合（含自身；deptId 为 null 返回空） */
    List<Long> resolveDeptIdsWithChildren(Long deptId);

    /** 角色解析摘要（预演展示用） */
    record RoleBrief(Long id, String code, String name, String source) {
    }

    /** 例外规则摘要（预演展示用） */
    record RuleBrief(Long id, Long roleId, String tier, String effect,
                     String objectType, String objectValue, String conditions) {
    }

    /** 预演结果 */
    record DataPreview(
            Long userId,
            Long deptId,
            Long domainId,
            String tableName,
            boolean platformPass,
            int dataScope,
            List<RoleBrief> roles,
            List<RuleBrief> matchedRules,
            /** 最终注入条件 SQL（null = 全量可见） */
            String condition,
            long totalRows,
            long visibleRows,
            List<String> notes
    ) {
    }
}
