package com.material.approval.dto;

import java.time.LocalDateTime;

public record TaskVO(
        String taskId,
        String taskName,
        String processInstanceId,
        String processName,
        String businessName,
        String title,
        String applicantName,
        String applicantDeptName,
        LocalDateTime createTime,
        LocalDateTime startTime,
        String prevTaskName,
        String prevOperatorName) {
}
