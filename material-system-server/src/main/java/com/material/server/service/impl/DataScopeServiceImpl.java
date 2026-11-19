package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.material.server.auth.DataRowPermissionHandler;
import com.material.server.auth.UserContext;
import com.material.server.entity.SysDataRule;
import com.material.server.entity.SysDept;
import com.material.server.entity.SysGrant;
import com.material.server.entity.SysRole;
import com.material.server.entity.SysRoleDept;
import com.material.server.entity.SysUser;
import com.material.server.entity.SysUserRole;
import com.material.server.mapper.SysDataRuleMapper;
import com.material.server.mapper.SysDeptMapper;
import com.material.server.mapper.SysGrantMapper;
import com.material.server.mapper.SysRoleDeptMapper;
import com.material.server.mapper.SysRoleMapper;
import com.material.server.mapper.SysUserMapper;
import com.material.server.mapper.SysUserRoleMapper;
import com.material.server.service.AuditService;
import com.material.server.service.DataScopeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.sf.jsqlparser.expression.Expression;
import net.sf.jsqlparser.expression.LongValue;
import net.sf.jsqlparser.expression.Parenthesis;
import net.sf.jsqlparser.expression.operators.conditional.AndExpression;
import net.sf.jsqlparser.expression.operators.conditional.OrExpression;
import net.sf.jsqlparser.expression.operators.relational.EqualsTo;
import net.sf.jsqlparser.expression.operators.relational.IsNullExpression;
import net.sf.jsqlparser.expression.operators.relational.NotEqualsTo;
import net.sf.jsqlparser.schema.Column;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 数据范围解析服务实现（P2）。
 *
 * 行条件组合顺序：
 * 1. 域边界（写死，方案 §5.1 启发 4）：数据归属域 ≠ 当前域 → 不可见；NULL 视为未归属放行（D13）
 * 2. MAIN 层：data_scope 多角色取最大范围（sys_user_role ∪ sys_grant 部门挂角色）
 * 3. 例外规则（sys_data_rule）：ALLOW 放宽（final OR 规则条件）、DENY 收紧（final AND NOT 规则条件）
 *
 * 决策日志：运行时注入非全量条件写 sys_audit_log（category=DATA_DECISION）；预演不写。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DataScopeServiceImpl implements DataScopeService {

    /** data_scope 最大范围优先级（方案 §5.1）：1 全部 > 4 本部门及以下 > 3 本部门 > 2 自定义 > 5 仅本人 */
    private static final List<Integer> SCOPE_PRIORITY = List.of(1, 4, 3, 2, 5);

    private final SysRoleMapper sysRoleMapper;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final SysDeptMapper sysDeptMapper;
    private final SysRoleDeptMapper sysRoleDeptMapper;
    private final SysGrantMapper sysGrantMapper;
    private final SysUserMapper sysUserMapper;
    private final SysDataRuleMapper sysDataRuleMapper;
    private final AuditService auditService;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    @Override
    public Expression buildRowCondition(UserContext.JwtUser user, String tableName) {
        BuildOutcome outcome = doBuildRowCondition(user, tableName, true);
        return outcome.condition();
    }

    /** 单次行条件构建（含例外规则叠加）；audit=true 时写决策日志 */
    private BuildOutcome doBuildRowCondition(UserContext.JwtUser user, String tableName, boolean audit) {
        List<Expression> conditions = new ArrayList<>();

        // 域边界（写死）：数据归属域 ≠ 当前域 → 不可见；NULL 视为未归属放行（D13）
        if (user.domainId() != null) {
            conditions.add(withNullPass(eq("domain_id", user.domainId())));
        }

        int scope = resolveMainDataScope(user.userId(), user.deptId());
        switch (scope) {
            case 1 -> { /* 本域全部：仅域边界；无域上下文时全可见 */ }
            case 3 -> conditions.add(withNullPass(eq("dept_id", user.deptId())));
            case 4 -> conditions.add(withNullPass(deptIn(resolveDeptIdsWithChildren(user.deptId()), "dept_id")));
            case 5 -> conditions.add(withNullPass(eq("create_by", user.userId())));
            case 2 -> {
                List<Long> roleIds = List.copyOf(resolveRoleSources(user.userId(), user.deptId()).keySet());
                List<Long> deptIds = resolveCustomDeptIds(roleIds);
                // 自定义范围未配置 → 安全拒绝（注入恒假条件）
                conditions.add(deptIds.isEmpty() ? alwaysFalse() : withNullPass(deptIn(deptIds, "dept_id")));
            }
            default -> { }
        }

        Expression base = conditions.stream()
                .reduce(DataScopeServiceImpl::and)
                .orElse(null);

        // 例外规则叠加（P2 批次 4）
        List<SysDataRule> matched = loadMatchedRules(
                List.copyOf(resolveRoleSources(user.userId(), user.deptId()).keySet()), user.domainId(), tableName);
        Expression condition = applyRules(base, matched, tableName);

        if (audit && condition != null) {
            auditService.logAuthzChange("DATA_DECISION", user.domainId(), "table:" + tableName,
                    Map.of("userId", user.userId(), "dataScope", scope,
                            "ruleCount", matched.size(), "condition", String.valueOf(condition)));
        }
        return new BuildOutcome(condition, scope, matched);
    }

    private record BuildOutcome(Expression condition, int scope, List<SysDataRule> matchedRules) {
    }

    /**
     * 例外规则叠加：ALLOW 放宽（OR），DENY 收紧（AND 否定条件）。
     * base 为 null（全量可见）时 ALLOW 无意义、DENY 仍生效。
     * DENY 否定必须是「空值安全」的显式否定（col IS NULL OR col != v），
     * 而非 NOT (col = v)——后者对 NULL 列求值为 NULL，会误杀未归属行。
     */
    private Expression applyRules(Expression base, List<SysDataRule> rules, String tableName) {
        Expression allowAcc = null;
        Expression denyAcc = null;
        for (SysDataRule rule : rules) {
            List<RuleLeaf> leaves = parseRuleLeaves(rule.getConditions());
            if (leaves.isEmpty()) {
                continue;
            }
            if ("ALLOW".equalsIgnoreCase(rule.getEffect())) {
                Expression rc = allowCond(leaves);
                allowAcc = allowAcc == null ? rc : or(allowAcc, rc);
            } else if ("DENY".equalsIgnoreCase(rule.getEffect())) {
                Expression rc = denyCond(leaves);
                denyAcc = denyAcc == null ? rc : and(denyAcc, rc);
            } else {
                log.warn("[数据权限] 未知 effect={}，忽略规则 id={}", rule.getEffect(), rule.getId());
            }
        }
        Expression finalCondition = base;
        if (allowAcc != null && finalCondition != null) {
            finalCondition = or(finalCondition, allowAcc);
        }
        if (denyAcc != null) {
            finalCondition = finalCondition == null ? denyAcc : and(finalCondition, denyAcc);
        }
        if (!rules.isEmpty()) {
            log.debug("[数据权限] 例外规则命中 table={} rules={} allow={} deny={}",
                    tableName, rules.size(), allowAcc != null, denyAcc != null);
        }
        return finalCondition;
    }

    /** 规则条件叶子：一列 + 一组目标值（*_in 多值 / *_eq 单值） */
    private record RuleLeaf(String column, List<Long> values) {
    }

    /** conditions JSON → 叶子列表（多键 AND）；解析失败返回空列表（忽略该规则） */
    private List<RuleLeaf> parseRuleLeaves(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            Map<String, Object> map = objectMapper.readValue(json, new TypeReference<Map<String, Object>>() { });
            List<RuleLeaf> leaves = new ArrayList<>();
            if (map.get("domain_id_in") instanceof List<?> ids && !ids.isEmpty()) {
                leaves.add(new RuleLeaf("domain_id", toLongs(ids)));
            }
            if (map.get("dept_id_in") instanceof List<?> ids && !ids.isEmpty()) {
                leaves.add(new RuleLeaf("dept_id", toLongs(ids)));
            }
            if (map.get("create_by_eq") instanceof Number n) {
                leaves.add(new RuleLeaf("create_by", List.of(n.longValue())));
            }
            return leaves;
        } catch (Exception ex) {
            log.warn("[数据权限] 例外规则 conditions 解析失败，忽略该规则: {}", json, ex);
            return List.of();
        }
    }

    /** ALLOW 可见侧：多键 AND，*_in 列内 OR 等值链 */
    private Expression allowCond(List<RuleLeaf> leaves) {
        Expression result = null;
        for (RuleLeaf leaf : leaves) {
            Expression leafCond = deptIn(leaf.values(), leaf.column());
            result = result == null ? leafCond : and(result, leafCond);
        }
        return result;
    }

    /** DENY 可见侧（空值安全）：每叶 (col IS NULL OR col != v...)，多叶 AND */
    private Expression denyCond(List<RuleLeaf> leaves) {
        Expression result = null;
        for (RuleLeaf leaf : leaves) {
            IsNullExpression isNull = new IsNullExpression();
            isNull.setLeftExpression(new Column(leaf.column()));
            Expression allNe = eq(leaf.column(), leaf.values().get(0), false);
            for (int i = 1; i < leaf.values().size(); i++) {
                allNe = new AndExpression(allNe, eq(leaf.column(), leaf.values().get(i), false));
            }
            Expression visibleSide = new Parenthesis(new OrExpression(new Parenthesis(isNull), allNe));
            result = result == null ? visibleSide : and(result, visibleSide);
        }
        return result;
    }

    @Override
    public DataPreview preview(Long userId, Long deptId, Long domainId, String tableName) {
        String table = tableName == null ? "" : tableName.toLowerCase();
        if (!DataRowPermissionHandler.INJECTED_TABLES.contains(table)) {
            throw new IllegalArgumentException("表不在行级注入白名单: " + tableName);
        }
        SysUser targetUser = sysUserMapper.selectById(userId);
        if (targetUser == null || targetUser.getDeleted() != null && targetUser.getDeleted() == 1) {
            throw new IllegalArgumentException("目标用户不存在: " + userId);
        }

        List<String> notes = new ArrayList<>();
        boolean platformPass = "PLATFORM".equals(targetUser.getUserType());

        // 角色解析（直挂 ∪ 部门挂角色）
        Map<Long, String> roleSources = resolveRoleSources(userId, deptId);
        List<RoleBrief> roles = roleSources.isEmpty() ? List.of() : sysRoleMapper.selectBatchIds(roleSources.keySet())
                .stream()
                .filter(r -> r.getStatus() != null && r.getStatus() == 1 && r.getDeleted() == 0)
                .map(r -> new RoleBrief(r.getId(), r.getRoleCode(), r.getRoleName(), roleSources.get(r.getId())))
                .toList();

        // PLATFORM 直通：不注入任何条件，全量可见
        if (platformPass) {
            notes.add("PLATFORM 平台超管：跳过行级注入，全量可见");
            return new DataPreview(userId, deptId, domainId, table, true, 1, roles,
                    List.of(), null, countRows(table, null), countRows(table, null), notes);
        }

        UserContext.JwtUser simUser = new UserContext.JwtUser(userId, targetUser.getUsername(),
                deptId, domainId, targetUser.getUserType(), List.of(), List.of(), 0L);
        BuildOutcome outcome = doBuildRowCondition(simUser, table, false);

        long total = countRows(table, null);
        long visible = outcome.condition() == null ? total : countRows(table, outcome.condition());

        notes.add("data_scope=" + outcome.scope() + "（" + scopeLabel(outcome.scope()) + "）");
        if (domainId == null) {
            notes.add("无域上下文：未启用域边界（对应前端不带 X-Domain-Id 的请求）");
        }
        if (outcome.condition() == null) {
            notes.add("未注入行条件：全量可见");
        }
        if (!outcome.matchedRules().isEmpty()) {
            notes.add("命中例外规则 " + outcome.matchedRules().size() + " 条（ALLOW 放宽 / DENY 收紧）");
        }

        List<RuleBrief> ruleBriefs = outcome.matchedRules().stream()
                .map(r -> new RuleBrief(r.getId(), r.getRoleId(), r.getTier(), r.getEffect(),
                        r.getObjectType(), r.getObjectValue(), r.getConditions()))
                .toList();

        return new DataPreview(userId, deptId, domainId, table, false, outcome.scope(),
                roles, ruleBriefs,
                outcome.condition() == null ? null : String.valueOf(outcome.condition()),
                total, visible, notes);
    }

    @Override
    public List<Long> resolveDeptIdsWithChildren(Long deptId) {
        if (deptId == null) {
            return List.of();
        }
        SysDept self = sysDeptMapper.selectById(deptId);
        if (self == null) {
            return List.of();
        }
        // 自身 + ancestors 前缀匹配（如 self.ancestors="0,1" → 子部门 ancestors="0,1,x"）
        return sysDeptMapper.selectList(new LambdaQueryWrapper<SysDept>()
                        .eq(SysDept::getId, deptId)
                        .or().likeRight(SysDept::getAncestors, self.getAncestors() + ","))
                .stream().map(SysDept::getId).toList();
    }

    /**
     * 角色解析：sys_user_role 直挂 ∪ sys_grant 部门挂角色（批次 3 泛化授权）。
     * 直挂优先；同一角色两种途径并存时标记 direct。
     */
    private Map<Long, String> resolveRoleSources(Long userId, Long deptId) {
        Map<Long, String> sources = new LinkedHashMap<>();
        sysUserRoleMapper.selectList(new LambdaQueryWrapper<SysUserRole>().eq(SysUserRole::getUserId, userId))
                .forEach(ur -> sources.put(ur.getRoleId(), "direct"));
        if (deptId != null) {
            sysGrantMapper.selectList(new LambdaQueryWrapper<SysGrant>()
                            .eq(SysGrant::getPrincipalType, "DEPT")
                            .eq(SysGrant::getPrincipalId, deptId)
                            .eq(SysGrant::getEnabled, 1))
                    .forEach(g -> sources.putIfAbsent(g.getRoleId(), "dept_grant"));
        }
        return sources;
    }

    /** MAIN 层 data_scope：多角色取最大范围；无角色 → 5 仅本人 */
    private int resolveMainDataScope(Long userId, Long deptId) {
        List<Long> roleIds = List.copyOf(resolveRoleSources(userId, deptId).keySet());
        if (roleIds.isEmpty()) {
            return 5; // 无角色 → 仅本人（最小范围）
        }
        List<Integer> scopes = sysRoleMapper.selectBatchIds(roleIds).stream()
                .filter(r -> r.getStatus() != null && r.getStatus() == 1 && r.getDeleted() == 0)
                .map(SysRole::getDataScope)
                .filter(s -> s != null && SCOPE_PRIORITY.contains(s))
                .toList();
        return SCOPE_PRIORITY.stream()
                .filter(scopes::contains)
                .findFirst()
                .orElse(5);
    }

    /** 自定义部门（data_scope=2）：角色关联部门汇总 */
    private List<Long> resolveCustomDeptIds(List<Long> roleIds) {
        if (roleIds.isEmpty()) {
            return List.of();
        }
        return sysRoleDeptMapper.selectList(
                        new LambdaQueryWrapper<SysRoleDept>().in(SysRoleDept::getRoleId, roleIds))
                .stream().map(SysRoleDept::getDeptId).distinct().toList();
    }

    /**
     * 命中的例外规则：启用中、角色匹配、域匹配（rule.domain_id 为 null 或等于当前域）、
     * 目标匹配（object_type=ALL 或 TABLE+object_value=表名）。
     */
    private List<SysDataRule> loadMatchedRules(List<Long> roleIds, Long domainId, String tableName) {
        if (roleIds.isEmpty()) {
            return List.of();
        }
        LambdaQueryWrapper<SysDataRule> qw = new LambdaQueryWrapper<>();
        qw.eq(SysDataRule::getEnabled, 1)
                .in(SysDataRule::getRoleId, roleIds);
        if (domainId != null) {
            qw.and(w -> w.isNull(SysDataRule::getDomainId).or().eq(SysDataRule::getDomainId, domainId));
        } else {
            qw.isNull(SysDataRule::getDomainId);
        }
        qw.and(w -> w.eq(SysDataRule::getObjectType, "ALL")
                .or(w2 -> w2.eq(SysDataRule::getObjectType, "TABLE").eq(SysDataRule::getObjectValue, tableName)));
        qw.orderByAsc(SysDataRule::getId);
        return sysDataRuleMapper.selectList(qw);
    }

    private static List<Long> toLongs(List<?> values) {
        return values.stream()
                .filter(v -> v instanceof Number)
                .map(v -> ((Number) v).longValue())
                .toList();
    }

    /** 行数统计（含逻辑删除过滤；condition 非 null 时叠加行条件） */
    private long countRows(String table, Expression condition) {
        String sql = "SELECT COUNT(*) FROM " + table + " WHERE deleted = 0"
                + (condition == null ? "" : " AND (" + condition + ")");
        Long count = jdbcTemplate.queryForObject(sql, Long.class);
        return count == null ? 0L : count;
    }

    private static String scopeLabel(int scope) {
        return switch (scope) {
            case 1 -> "全部";
            case 2 -> "自定义";
            case 3 -> "本部门";
            case 4 -> "本部门及以下";
            case 5 -> "仅本人";
            default -> "未知";
        };
    }

    // ---------- jsqlparser 条件构造 ----------

    private static Expression eq(String column, Long value) {
        return eq(column, value, true);
    }

    /** 列等值/不等值条件；negate=false 生成 !=（DENY 可见侧用） */
    private static Expression eq(String column, Long value, boolean negate) {
        if (value == null) {
            return negate ? alwaysFalse() : alwaysTrue();
        }
        if (negate) {
            EqualsTo equalsTo = new EqualsTo();
            equalsTo.setLeftExpression(new Column(column));
            equalsTo.setRightExpression(new LongValue(value));
            return equalsTo;
        }
        NotEqualsTo notEquals = new NotEqualsTo();
        notEquals.setLeftExpression(new Column(column));
        notEquals.setRightExpression(new LongValue(value));
        return notEquals;
    }

    /** 恒真条件 1 = 1（DENY 列值为 null 时不收紧该叶） */
    private static Expression alwaysTrue() {
        EqualsTo trueEquals = new EqualsTo();
        trueEquals.setLeftExpression(new LongValue(1));
        trueEquals.setRightExpression(new LongValue(1));
        return trueEquals;
    }

    /** col = x OR col IS NULL（NULL 归属视为未归属放行，D13 渐进启用），整体加括号 */
    private static Expression withNullPass(Expression equalsCondition) {
        IsNullExpression isNull = new IsNullExpression();
        isNull.setLeftExpression(((EqualsTo) equalsCondition).getLeftExpression());
        return new Parenthesis(new OrExpression(equalsCondition, isNull));
    }

    /** 列集合：OR 等值链（规避 jsqlparser 版本 InExpression API 差异），整体加括号 */
    private static Expression deptIn(List<Long> deptIds, String column) {
        Expression result = eq(column, deptIds.get(0));
        for (int i = 1; i < deptIds.size(); i++) {
            result = new OrExpression(result, eq(column, deptIds.get(i)));
        }
        return new Parenthesis(result);
    }

    private static Expression and(Expression left, Expression right) {
        return new AndExpression(new Parenthesis(left), new Parenthesis(right));
    }

    private static Expression or(Expression left, Expression right) {
        return new OrExpression(new Parenthesis(left), new Parenthesis(right));
    }

    /** 恒假条件 1 = 0（安全拒绝） */
    private static Expression alwaysFalse() {
        EqualsTo falseEquals = new EqualsTo();
        falseEquals.setLeftExpression(new LongValue(1));
        falseEquals.setRightExpression(new LongValue(0));
        return falseEquals;
    }
}
