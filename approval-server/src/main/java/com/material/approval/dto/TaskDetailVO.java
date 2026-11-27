package com.material.approval.dto;

import java.time.LocalDateTime;
import java.util.List;

public record TaskDetailVO(
        String taskId,
        String taskName,
        String processInstanceId,
        String processName,
        String title,
        String businessNo,
        String businessType,
        Long businessId,
        Long applicantId,
        String applicantName,
        String status,
        String formData,
        LocalDateTime createTime,
        List<TimelineItem> timeline,
        List<RejectTarget> rejectTargets,
        List<InstanceDetailVO.FlowNodeVO> nodeChain,
        List<InstanceDetailVO.CcUserVO> ccUsers,
        List<InstanceDetailVO.CurrentNode> currentNodes) {

    public record TimelineItem(String taskName, String action, String operatorName, String comment, LocalDateTime time) {
    }

    /** 驳回可选目标：nodeKey 为空字符串表示「终止流程」，__start__ 表示退回发起人 */
    public record RejectTarget(String nodeKey, String nodeName, String operators) {
    }
}
