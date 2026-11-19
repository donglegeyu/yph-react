package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.auth.UserContext;
import com.material.server.entity.SysDept;
import com.material.server.entity.SysRole;
import com.material.server.entity.SysRoleDept;
import com.material.server.entity.SysUserRole;
import com.material.server.mapper.SysDeptMapper;
import com.material.server.mapper.SysRoleDeptMapper;
import com.material.server.mapper.SysRoleMapper;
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
import net.sf.jsqlparser.schema.Column;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 数据范围解析服务实现（P2）。
 *
 * 行条件组合顺序：域边界（写死）AND MAIN 层（data_scope 解析）。
 * 决策日志：注入非全量条件时写 sys_audit_log（category=DATA_DECISION），
 * 例外规则命中记录随预演器批次补充；应用日志 debug 级记录每次注入。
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
    private final AuditService auditService;

    @Override
    public Expression buildRowCondition(UserContext.JwtUser user, String tableName) {
        List<Expression> conditions = new ArrayList<>();

        // 域边界（写死，方案 §5.1 启发 4）：数据归属域 ≠ 当前域 → 不可见；NULL 视为未归属放行（D13）
        if (user.domainId() != null) {
            conditions.add(withNullPass(eq("domain_id", user.domainId())));
        }

        int scope = resolveMainDataScope(user.userId());
        switch (scope) {
            case 1 -> { /* 本域全部：仅域边界；无域上下文时全可见 */ }
            case 3 -> conditions.add(withNullPass(eq("dept_id", user.deptId())));
            case 4 -> conditions.add(withNullPass(deptIn(resolveDeptIdsWithChildren(user.deptId()), "dept_id")));
            case 5 -> conditions.add(withNullPass(eq("create_by", user.userId())));
            case 2 -> {
                List<Long> deptIds = resolveCustomDeptIds(user.userId());
                // 自定义范围未配置 → 安全拒绝（注入恒假条件）
                conditions.add(deptIds.isEmpty() ? alwaysFalse() : withNullPass(deptIn(deptIds, "dept_id")));
            }
            default -> { }
        }

        if (conditions.isEmpty()) {
            return null;
        }
        Expression condition = conditions.stream()
                .reduce(DataScopeServiceImpl::and)
                .orElse(null);
        log.debug("[数据权限] 注入行条件 table={} userId={} scope={} condition={}",
                tableName, user.userId(), scope, condition);
        auditService.logAuthzChange("DATA_DECISION", user.domainId(), "table:" + tableName,
                Map.of("userId", user.userId(), "dataScope", scope, "condition", String.valueOf(condition)));
        return condition;
    }

    @Override
    public int resolveMainDataScope(Long userId) {
        List<Long> roleIds = sysUserRoleMapper.selectList(
                        new LambdaQueryWrapper<SysUserRole>().eq(SysUserRole::getUserId, userId))
                .stream().map(SysUserRole::getRoleId).toList();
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

    /** 自定义部门（data_scope=2）：角色关联部门汇总 */
    private List<Long> resolveCustomDeptIds(Long userId) {
        List<Long> roleIds = sysUserRoleMapper.selectList(
                        new LambdaQueryWrapper<SysUserRole>().eq(SysUserRole::getUserId, userId))
                .stream().map(SysUserRole::getRoleId).toList();
        if (roleIds.isEmpty()) {
            return List.of();
        }
        return sysRoleDeptMapper.selectList(
                        new LambdaQueryWrapper<SysRoleDept>().in(SysRoleDept::getRoleId, roleIds))
                .stream().map(SysRoleDept::getDeptId).distinct().toList();
    }

    // ---------- jsqlparser 条件构造 ----------

    private static Expression eq(String column, Long value) {
        if (value == null) {
            return alwaysFalse();
        }
        EqualsTo equalsTo = new EqualsTo();
        equalsTo.setLeftExpression(new Column(column));
        equalsTo.setRightExpression(new LongValue(value));
        return equalsTo;
    }

    /** col = x OR col IS NULL（NULL 归属视为未归属放行，D13 渐进启用），整体加括号 */
    private static Expression withNullPass(Expression equalsCondition) {
        IsNullExpression isNull = new IsNullExpression();
        isNull.setLeftExpression(((EqualsTo) equalsCondition).getLeftExpression());
        return new Parenthesis(new OrExpression(equalsCondition, isNull));
    }

    /** 部门集合：OR 等值链（规避 jsqlparser 版本 InExpression API 差异），整体加括号 */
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

    /** 恒假条件 1 = 0（安全拒绝） */
    private static Expression alwaysFalse() {
        EqualsTo falseEquals = new EqualsTo();
        falseEquals.setLeftExpression(new LongValue(1));
        falseEquals.setRightExpression(new LongValue(0));
        return falseEquals;
    }
}
