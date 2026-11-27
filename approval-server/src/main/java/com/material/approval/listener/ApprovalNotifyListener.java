package com.material.approval.listener;

import com.material.approval.client.NotifyClient;
import org.flowable.common.engine.api.delegate.event.FlowableEngineEntityEvent;
import org.flowable.engine.delegate.DelegateExecution;
import org.flowable.engine.delegate.event.AbstractFlowableEngineEventListener;
import org.flowable.identitylink.api.IdentityLink;
import org.flowable.task.service.impl.persistence.entity.TaskEntity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * 全局任务创建监听器：审批节点到达 → 推送待办站内信到主服务。
 *
 * 时序依据（Flowable 7.2.0 字节码核实）：UserTaskActivityBehavior.execute 内
 * insertTask → handleAssignments（写候选人 identity link）→ 派发 TASK_CREATED，
 * 故本监听器触发时 task.getCandidates() 缓存命中、数据完整。
 *
 * 设计要点：
 * - 只监听 TASK_CREATED（不监听 TASK_ASSIGNED，避免同一任务双发）；
 * - 任务上下文取 DelegateExecution（持久化缓存读取）：businessNo 取 businessKey，
 *   title/applicantName/applicantId 取流程变量——不查 appr_business_link
 *   （首节点 TASK_CREATED 触发时该行尚未 insert，存在时序缺陷）；
 * - isFailOnException 返回 false：通知失败不回滚审批事务；
 * - app.notify.enabled=false 时整体静默（灰度开关）；
 * - HTTP 发送经 NotifyClient @Async 切出审批线程。
 */
@Component
public class ApprovalNotifyListener extends AbstractFlowableEngineEventListener {

    private static final Logger log = LoggerFactory.getLogger(ApprovalNotifyListener.class);

    private final NotifyClient notifyClient;

    @Value("${app.notify.enabled:true}")
    private boolean enabled;

    public ApprovalNotifyListener(NotifyClient notifyClient) {
        this.notifyClient = notifyClient;
    }

    @Override
    public boolean isFailOnException() {
        // 通知失败绝不影响审批主流程
        return false;
    }

    @Override
    protected void taskCreated(FlowableEngineEntityEvent event) {
        if (!enabled || !(event.getEntity() instanceof TaskEntity task)) {
            return;
        }
        try {
            DelegateExecution execution = getExecution(event);
            if (execution == null) {
                log.warn("审批待办通知跳过：execution 不可取 taskId={}", task.getId());
                return;
            }
            String applicantId = str(execution.getVariable("applicantId"));
            // 收集候选人（type=candidate：userId 直取、groupId=角色码交由主服务展开）
            List<String> candidateUserIds = new ArrayList<>();
            List<String> candidateGroups = new ArrayList<>();
            for (IdentityLink link : task.getCandidates()) {
                if (link.getUserId() != null && !link.getUserId().isBlank()) {
                    candidateUserIds.add(link.getUserId());
                } else if (link.getGroupId() != null && !link.getGroupId().isBlank()) {
                    candidateGroups.add(link.getGroupId());
                }
            }
            String assignee = task.getAssignee();
            // 申请人也在审批链上（自审场景）→ 主服务端统一排除，此处透传即可
            notifyClient.sendApprovalTodo(
                    task.getId(),
                    task.getProcessInstanceId(),
                    execution.getProcessInstanceBusinessKey(),
                    str(execution.getVariable("title")),
                    applicantId,
                    str(execution.getVariable("applicantName")),
                    assignee,
                    candidateUserIds,
                    candidateGroups);
        } catch (Exception e) {
            log.error("审批待办通知处理异常 taskId={}", task.getId(), e);
        }
    }

    private String str(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
