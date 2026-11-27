package com.material.approval.dto;

import java.util.List;

/**
 * 审批动作请求。
 * comment：审批意见。
 * targetNodeKey：仅驳回时使用——为空表示终止流程；有值表示退回到指定节点（__start__ 表示退回发起人）。
 * ccUserIds / ccUserNames：本次操作追加的抄送人（两数组按索引对应，可为空）。
 */
public record ActionRequest(String comment, String targetNodeKey, List<Long> ccUserIds, List<String> ccUserNames) {
}
