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
 * 解析规则（对齐钉钉组织架构审批）：
 *   - 按链顺序取各级负责人；负责人为空或与发起人相同（自审）的层级跳过；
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
