package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.common.Result;
import com.material.server.entity.NotifyMessage;
import com.material.server.entity.SysRole;
import com.material.server.entity.SysUserRole;
import com.material.server.mapper.SysRoleMapper;
import com.material.server.mapper.SysUserRoleMapper;
import com.material.server.service.NotifyMessageService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 审批待办到达通知入口（服务间调用，approval-server → material）。
 *
 * 流程：审批中心 TASK_CREATED 事件 → POST 本接口（X-Callback-Key 密钥校验，/api/internal/** 白名单放行）
 * → candidateGroups 按角色展开用户 → 与 candidateUserIds/assignee 合并去重
 * → 排除申请人（申请人自己也在审批链上时不给自己发）→ 按模板 approval_todo 落站内信。
 *
 * 幂等：taskId 兜底查重——同一任务重复推送不产生第二条消息（content 含 taskId 水印）。
 * 失败策略：通知非关键路径，任何异常仅记日志并返回失败应答，不影响审批侧。
 */
@RestController
@RequestMapping("/api/internal/notify")
public class InternalNotifyController {

    private static final Logger log = LoggerFactory.getLogger(InternalNotifyController.class);

    private static final String KEY_HEADER = "X-Callback-Key";

    private static final String TEMPLATE_APPROVAL_TODO = "approval_todo";

    private final NotifyMessageService notifyMessageService;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final SysRoleMapper sysRoleMapper;

    @Value("${app.approval.callback-key:internal-callback-key}")
    private String callbackKey;

    public InternalNotifyController(NotifyMessageService notifyMessageService,
                                    SysUserRoleMapper sysUserRoleMapper,
                                    SysRoleMapper sysRoleMapper) {
        this.notifyMessageService = notifyMessageService;
        this.sysUserRoleMapper = sysUserRoleMapper;
        this.sysRoleMapper = sysRoleMapper;
    }

    @PostMapping("/approval-todo")
    public Result<Integer> onApprovalTodo(@RequestHeader(value = KEY_HEADER, required = false) String key,
                                          @RequestBody Map<String, Object> body) {
        if (!callbackKey.equals(key)) {
            return Result.error(401, "无效的回调密钥");
        }
        try {
            String taskId = str(body.get("taskId"));
            String businessNo = str(body.get("businessNo"));
            String title = str(body.get("title"));
            String applicantName = str(body.get("applicantName"));
            Long applicantId = toLong(body.get("applicantId"));
            String assignee = str(body.get("assignee"));

            if (taskId == null || businessNo == null) {
                return Result.error(400, "缺少 taskId 或 businessNo");
            }

            // 1. 收件人合并：assignee + candidateUserIds + candidateGroups(角色展开)
            Set<Long> receiverIds = new LinkedHashSet<>();
            addUserId(receiverIds, assignee);
            if (body.get("candidateUserIds") instanceof List<?> candidateUserIds) {
                for (Object item : candidateUserIds) {
                    addUserId(receiverIds, str(item));
                }
            }
            if (body.get("candidateGroups") instanceof List<?> candidateGroups) {
                for (Object item : candidateGroups) {
                    expandRole(receiverIds, str(item));
                }
            }

            // 2. 排除申请人（申请人自己在审批链上时去重不发）
            if (applicantId != null) {
                receiverIds.remove(applicantId);
            }
            if (receiverIds.isEmpty()) {
                log.info("审批待办通知无有效收件人，跳过 taskId={} businessNo={}", taskId, businessNo);
                return Result.success(0);
            }

            // 3. taskId 幂等兜底：同任务已发过（content 含水印）不重发
            String watermark = "[taskId:" + taskId + "]";
            Long sent = notifyMessageService.lambdaQuery()
                    .eq(NotifyMessage::getTemplateCode, TEMPLATE_APPROVAL_TODO)
                    .like(NotifyMessage::getContent, watermark)
                    .count();
            if (sent != null && sent > 0) {
                log.info("审批待办通知已发送过，跳过重复推送 taskId={}", taskId);
                return Result.success(0);
            }

            // 4. 发送（统一文案模板）
            Map<String, Object> params = Map.of(
                    "taskName", title == null ? "审批任务" : title,
                    "businessNo", businessNo,
                    "applicantName", applicantName == null ? "" : applicantName,
                    "taskIdWatermark", watermark);
            int count = notifyMessageService.sendByTemplate(TEMPLATE_APPROVAL_TODO,
                    new ArrayList<>(receiverIds), params, null);
            log.info("审批待办通知发送成功 taskId={} businessNo={} 收件人{}人", taskId, businessNo, count);
            return Result.success(count);
        } catch (Exception e) {
            log.error("审批待办通知处理失败 taskId={}", body.get("taskId"), e);
            return Result.error(500, "通知发送失败");
        }
    }

    /** 角色 → 用户展开：sys_user_role 关联 + 角色启用校验（停用角色不通知） */
    private void expandRole(Set<Long> receiverIds, String roleCode) {
        if (roleCode == null || roleCode.isBlank()) {
            return;
        }
        SysRole role = sysRoleMapper.selectOne(new LambdaQueryWrapper<SysRole>()
                .eq(SysRole::getRoleCode, roleCode)
                .eq(SysRole::getStatus, 1)
                .last("limit 1"));
        if (role == null) {
            log.warn("审批待办通知角色不存在或已停用，跳过 roleCode={}", roleCode);
            return;
        }
        List<SysUserRole> links = sysUserRoleMapper.selectList(new LambdaQueryWrapper<SysUserRole>()
                .eq(SysUserRole::getRoleId, role.getId()));
        for (SysUserRole link : links) {
            if (link.getUserId() != null) {
                receiverIds.add(link.getUserId());
            }
        }
    }

    private void addUserId(Set<Long> receiverIds, String userIdStr) {
        Long userId = toLong(userIdStr);
        if (userId != null) {
            receiverIds.add(userId);
        }
    }

    private Long toLong(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.longValue();
        }
        try {
            String s = String.valueOf(value).trim();
            return s.isEmpty() ? null : Long.valueOf(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String str(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
