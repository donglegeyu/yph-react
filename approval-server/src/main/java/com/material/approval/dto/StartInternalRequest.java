package com.material.approval.dto;

import java.util.List;
import java.util.Map;

/**
 * 业务服务内部发起审批请求（/internal/instances，密钥头校验，不走 JWT）。
 * applicantDeptChain：P4 组织架构审批，发起人部门链（本人部门→根），
 * 元素含 deptId/deptName/level/leaderUserId；由主服务（同库可查 sys_dept）组装，可为 null。
 * applicantDeptName：申请人部门名称快照（审批库无部门表，展示用名称由业务方发起时传入）。
 */
public record StartInternalRequest(
        String businessType,
        Long businessId,
        String businessNo,
        String title,
        Map<String, Object> formData,
        Long applicantId,
        String applicantName,
        Long deptId,
        List<Long> ccUserIds,
        List<String> ccUserNames,
        List<Map<String, Object>> applicantDeptChain,
        String applicantDeptName) {
}
