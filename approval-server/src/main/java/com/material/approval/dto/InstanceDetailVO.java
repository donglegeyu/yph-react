package com.material.approval.dto;

import java.time.LocalDateTime;
import java.util.List;

public record InstanceDetailVO(
        String instanceId,
        String processName,
        String title,
        String businessNo,
        String businessType,
        Long businessId,
        String applicantName,
        String status,
        String formData,
        LocalDateTime startTime,
        LocalDateTime endTime,
        List<CurrentNode> currentNodes,
        List<TaskDetailVO.TimelineItem> timeline,
        List<FlowNodeVO> nodeChain,
        List<CcUserVO> ccUsers) {

    public record CurrentNode(String nodeKey, String nodeName, String assigneeId) {
    }

    /**
     * 流程图节点。status：done 已处理 / active 审批中 / pending 未到达 / rejected 已驳回。
     * handlers 为处理人姓名；active 节点尚无处理人姓名时为空（前端显示「待处理」）。
     * time 为完成时间（active 节点为到达时间），durationMs 为节点耗时。
     * comment 为该节点最近一次操作的审批意见（未操作为 null）。
     */
    public record FlowNodeVO(String nodeKey, String nodeName, String status,
                             List<String> handlers, LocalDateTime time, Long durationMs, String comment) {
    }

    /** 抄送人 */
    public record CcUserVO(Long id, String name) {
    }
}
