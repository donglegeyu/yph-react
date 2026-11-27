package com.material.approval.service;

import com.material.approval.common.BizException;
import org.flowable.engine.delegate.DelegateExecution;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * P4 组织架构审批：BPMN 表达式解析 Bean（${orgResolver.xxx(execution, ...)}）。
 * 从流程变量 applicantDeptChain（发起时由主服务一次性注入的部门链快照）解析审批人，
 * 零跨库调用；发起后组织调整不影响在途流程（与钉钉一致）。
 *
 * 链元素结构（主服务 SysDeptService.getDeptChain 产出）：
 *   deptId / deptName / level（1=本人部门）/ leaderUserId（可为 null）
 *   deptRoleCodes（该部门挂的角色 code）/ users（成员 [{userId, roleCodes:[全局角色]}]）
 * 解析规则（对齐钉钉组织架构审批）：
 *   - 负责人：按链顺序取各级负责人；负责人为空或与发起人相同（自审）的层级跳过；
 *   - 指定角色：按链顺序取第一个命中节点（成员持角色或部门挂角色）的全部持有者，自审跳过；
 *   - 兜底 fallback：escalate=沿链找到底仍无人则发起失败并提示配置负责人（fail-fast）；
 *     transfer=转交 fallbackUserIds 指定成员；pass=不足时节点自动通过（编译 skipExpression）。
 */
@Component("orgResolver")
public class OrgResolver {

    /** 直属主管（部门负责人）：链上第一个非空且非发起人本人的负责人 */
    public String directLeader(DelegateExecution execution, String fallback, String fallbackUsers) {
        return leaderAt(execution, 1, fallback, fallbackUsers);
    }

    /** 第 level 级主管（连续多级主管第 N 级）：返回用户 id 串（转交多人时逗号分隔） */
    public String leaderAt(DelegateExecution execution, int level, String fallback, String fallbackUsers) {
        List<String> leaders = resolveLeaders(execution, level, fallback, fallbackUsers);
        return leaders.isEmpty() ? String.valueOf(applicantIdOf(execution)) : String.join(",", leaders);
    }

    /** 会签集合：链上前 level 级负责人（不足取已有，0 个走兜底） */
    public List<String> leaderChain(DelegateExecution execution, int level, String fallback, String fallbackUsers) {
        return resolveLeaders(execution, level, fallback, fallbackUsers);
    }

    /** pass 兜底判定：链上可解析负责人不足 level 个时节点自动通过（编译于 flowable:skipExpression） */
    public boolean shouldPass(DelegateExecution execution, int level) {
        return extractLeaders(execution).size() < level;
    }

    // ---------------- 指定角色（role-in-org：沿申请人部门链解析，V56 约定） ----------------

    /**
     * 指定角色（或签）：沿申请人部门链向上（含本级），返回链上第一个命中节点的持有者 userId 串。
     * 命中判定：a) 节点成员（users）持该全局角色；b) 节点挂了该角色（deptRoleCodes）→ 该节点全部成员。
     */
    public String roleAt(DelegateExecution execution, String roleCode, String fallback, String fallbackUsers) {
        List<String> holders = resolveRoleHolders(execution, roleCode, fallback, fallbackUsers);
        return holders.isEmpty() ? String.valueOf(applicantIdOf(execution)) : String.join(",", holders);
    }

    /** 指定角色（会签集合）：同 roleAt 的命中集合（并行多实例 collection） */
    public List<String> roleChain(DelegateExecution execution, String roleCode, String fallback, String fallbackUsers) {
        return resolveRoleHolders(execution, roleCode, fallback, fallbackUsers);
    }

    /** pass 兜底判定：链上无角色持有者时节点自动通过（编译于 flowable:skipExpression） */
    public boolean roleShouldPass(DelegateExecution execution, String roleCode) {
        return findRoleHolders(execution, roleCode).isEmpty();
    }

    // ---------------- 多来源会审（approvers 数组：采购权责手册混合会签/或签） ----------------

    /**
     * 多来源或签：各来源解析结果取并集（去重保序）作为 candidateUsers。
     * 规格（BpmnGenerator 编译进表达式，逗号分隔来源项）：
     *   dl = 部门负责人（申请人部门链上第一个非空且非本人的负责人）
     *   r:ROLE_X = 指定角色（沿链第一个命中节点的全部持有者）
     *   u:123 = 指定成员
     */
    public String multiAt(DelegateExecution execution, String spec) {
        List<String> ids = resolveMulti(execution, spec);
        return ids.isEmpty() ? String.valueOf(applicantIdOf(execution)) : String.join(",", ids);
    }

    /** 多来源会签集合：并行多实例 collection，各来源解析结果按来源顺序去重合并（每个通过者一个任务） */
    public List<String> multiChain(DelegateExecution execution, String spec) {
        return resolveMulti(execution, spec);
    }

    private List<String> resolveMulti(DelegateExecution execution, String spec) {
        List<String> merged = new ArrayList<>();
        String applicantId = applicantIdOf(execution);
        List<String> unresolved = new ArrayList<>();
        if (spec != null && !spec.isBlank()) {
            for (String item : spec.split(",")) {
                String source = item.trim();
                List<String> resolved = resolveMultiSource(execution, source, applicantId);
                if (resolved.isEmpty()) {
                    unresolved.add(source);
                    continue;
                }
                for (String uid : resolved) {
                    if (!merged.contains(uid)) {
                        merged.add(uid);
                    }
                }
            }
        }
        if (merged.isEmpty()) {
            throw new BizException(400, "多来源审批节点无法解析任何审批人（规格: " + spec
                    + (unresolved.isEmpty() ? "" : "；未命中来源: " + String.join(",", unresolved))
                    + "），请检查部门负责人配置、部门授权或成员全局角色");
        }
        return merged;
    }

    /** 单来源解析：dl=部门负责人 / r:角色code / u:成员id；未命中返回空集合（fail-fast 交给上游） */
    private List<String> resolveMultiSource(DelegateExecution execution, String source, String applicantId) {
        if (source == null || source.isBlank()) {
            return List.of();
        }
        if ("dl".equals(source)) {
            List<String> leaders = extractLeaders(execution);
            return leaders.isEmpty() ? List.of() : List.of(leaders.get(0));
        }
        if (source.startsWith("r:")) {
            return findRoleHolders(execution, source.substring(2));
        }
        if (source.startsWith("u:")) {
            String uid = source.substring(2);
            return uid.matches("\\d+") && !uid.equals(applicantId) ? List.of(uid) : List.of();
        }
        return List.of();
    }

    /** 沿链探测角色持有者（纯探测无兜底）：按链序取第一个非空命中集合；发起人自审跳过 */
    private List<String> findRoleHolders(DelegateExecution execution, String roleCode) {
        List<String> holders = new ArrayList<>();
        if (roleCode == null || roleCode.isBlank()) {
            return holders;
        }
        String applicantId = applicantIdOf(execution);
        Object chainObj = execution.getVariable("applicantDeptChain");
        if (!(chainObj instanceof List<?> chain)) {
            return holders;
        }
        for (Object item : chain) {
            if (!(item instanceof Map<?, ?> dept)) {
                continue;
            }
            // a) 节点成员直挂该全局角色
            for (String uid : memberHoldersByRole(dept, roleCode, applicantId)) {
                if (!holders.contains(uid)) {
                    holders.add(uid);
                }
            }
            if (!holders.isEmpty()) {
                return holders;
            }
            // b) 节点挂了该角色 → 该节点全部成员
            Object deptRoles = dept.get("deptRoleCodes");
            if (deptRoles instanceof List<?> codes && codes.contains(roleCode)) {
                Object usersObj = dept.get("users");
                if (usersObj instanceof List<?> users) {
                    for (Object u : users) {
                        if (u instanceof Map<?, ?> user && user.get("userId") != null) {
                            String uid = String.valueOf(user.get("userId"));
                            if (uid.matches("\\d+") && !uid.equals(applicantId) && !holders.contains(uid)) {
                                holders.add(uid);
                            }
                        }
                    }
                }
                if (!holders.isEmpty()) {
                    return holders;
                }
            }
        }
        return holders;
    }

    /** 提取节点成员中直挂该角色的 userId（跳过发起人自审）；优先子树快照（subtreeUsers），旧快照回退 users */
    private List<String> memberHoldersByRole(Map<?, ?> dept, String roleCode, String applicantId) {
        List<String> result = new ArrayList<>();
        Object usersObj = dept.get("subtreeUsers");
        if (!(usersObj instanceof List<?> subUsers) || subUsers.isEmpty()) {
            usersObj = dept.get("users");
        }
        if (!(usersObj instanceof List<?> list)) {
            return result;
        }
        for (Object u : list) {
            if (!(u instanceof Map<?, ?> user)) {
                continue;
            }
            Object rolesObj = user.get("roleCodes");
            if (rolesObj instanceof List<?> codes && codes.contains(roleCode) && user.get("userId") != null) {
                String uid = String.valueOf(user.get("userId"));
                if (uid.matches("\\d+") && !uid.equals(applicantId) && !result.contains(uid)) {
                    result.add(uid);
                }
            }
        }
        return result;
    }

    /** 角色持有者解析 + 兜底（复用 leader 兜底语义：escalate fail-fast / transfer / pass 保底） */
    private List<String> resolveRoleHolders(DelegateExecution execution, String roleCode,
                                            String fallback, String fallbackUsers) {
        List<String> holders = findRoleHolders(execution, roleCode);
        if (!holders.isEmpty()) {
            return holders;
        }
        String mode = fallback == null || fallback.isBlank() ? "escalate" : fallback;
        switch (mode) {
            case "pass":
                // skipExpression 先行跳过任务；此处仅保底防空集合
                List<String> passList = new ArrayList<>();
                passList.add(String.valueOf(applicantIdOf(execution)));
                return passList;
            case "transfer":
                List<String> transferred = splitFallbackUsers(fallbackUsers);
                if (!transferred.isEmpty()) {
                    return transferred;
                }
                throw new BizException(400, "审批节点配置了转交兜底但未指定转交人，请在流程设计中补充");
            case "escalate":
            default:
                throw new BizException(400, "沿部门链未找到持有角色 " + roleCode + " 的用户，"
                        + "请检查部门授权（部门挂角色）或成员全局角色配置，或调整节点兜底规则");
        }
    }

    // ---------------- 内部解析 ----------------

    private List<String> resolveLeaders(DelegateExecution execution, int level,
                                        String fallback, String fallbackUsers) {
        List<String> leaders = extractLeaders(execution);
        if (leaders.size() >= level) {
            return leaders.subList(0, level);
        }
        String mode = fallback == null || fallback.isBlank() ? "escalate" : fallback;
        switch (mode) {
            case "pass":
                // 自动通过：skipExpression 先行跳过任务；此处仅保底防空集合（多实例空 collection 行为不可靠）
                List<String> passList = new ArrayList<>(leaders);
                if (passList.isEmpty()) {
                    passList.add(String.valueOf(applicantIdOf(execution)));
                }
                return passList;
            case "transfer":
                List<String> transferred = splitFallbackUsers(fallbackUsers);
                if (!transferred.isEmpty()) {
                    return transferred;
                }
                throw new BizException(400, "审批节点配置了转交兜底但未指定转交人，请在流程设计中补充");
            case "escalate":
            default:
                throw new BizException(400, "沿部门链未找到足够的审批负责人（需 " + level + " 级，实得 "
                        + leaders.size() + " 级），请先在部门管理中配置部门负责人，或调整节点兜底规则");
        }
    }

    /** 按链顺序提取非空且非发起人本人的负责人（自审跳过，钉钉同款），已按链序去重 */
    private List<String> extractLeaders(DelegateExecution execution) {
        List<String> result = new ArrayList<>();
        String applicantId = applicantIdOf(execution);
        Object chainObj = execution.getVariable("applicantDeptChain");
        if (!(chainObj instanceof List<?> chain)) {
            return result;
        }
        for (Object item : chain) {
            if (!(item instanceof Map<?, ?> dept)) {
                continue;
            }
            Object leader = dept.get("leaderUserId");
            if (leader == null) {
                continue;
            }
            String leaderId = String.valueOf(leader);
            // 防脏数据（非数字），且发起人自审跳过
            if (!leaderId.matches("\\d+") || leaderId.equals(applicantId)) {
                continue;
            }
            if (!result.contains(leaderId)) {
                result.add(leaderId);
            }
        }
        return result;
    }

    private String applicantIdOf(DelegateExecution execution) {
        Object applicantId = execution.getVariable("applicantId");
        return applicantId == null ? null : String.valueOf(applicantId);
    }

    private List<String> splitFallbackUsers(String fallbackUsers) {
        List<String> users = new ArrayList<>();
        if (fallbackUsers != null && !fallbackUsers.isBlank()) {
            for (String id : fallbackUsers.split(",")) {
                if (!id.isBlank()) {
                    users.add(id.trim());
                }
            }
        }
        return users;
    }
}
