package com.material.approval.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 审批待办到达通知：approval-server → material 主服务。
 *
 * 地址：{主服务}/api/internal/notify/approval-todo，密钥头 X-Callback-Key 双方约定
 * （与 BusinessCallbackClient 的 app.callback.key 同一套约定，material 侧 /api/internal/** 放行）。
 * 发送失败仅记录日志，不阻断审批流程（通知非关键路径）。
 */
@Component
public class NotifyClient {

    private static final Logger log = LoggerFactory.getLogger(NotifyClient.class);

    private final RestTemplate restTemplate;

    @Value("${app.notify.url:http://localhost:8081}")
    private String baseUrl;

    @Value("${app.notify.key:internal-callback-key}")
    private String callbackKey;

    public NotifyClient() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        // 短超时：通知失败只丢一条站内信，不能拖垮审批线程
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        this.restTemplate = new RestTemplate(factory);
    }

    /**
     * 异步发送待办到达通知（@Async 经 Spring 代理生效）。
     * 调用方为 Flowable TASK_CREATED 事件监听器——在审批事务内同步收集数据后，
     * 必须把 HTTP 切出事务线程，避免 material 不可达时阻塞/拖垮审批事务。
     *
     * @param taskId           Flowable 任务 ID（幂等键）
     * @param instanceId       流程实例 ID
     * @param businessNo       业务单号（流程 businessKey）
     * @param title            申请标题（流程变量 title）
     * @param applicantId      申请人 userId（主服务用于收件人排除）
     * @param applicantName    申请人姓名
     * @param assignee         已签收审批人（可空）
     * @param candidateUserIds 候选人 userId 字符串列表（可空）
     * @param candidateGroups  候选角色码列表（主服务端按角色展开为用户，可空）
     */
    @Async("approvalNotifyExecutor")
    public void sendApprovalTodo(String taskId, String instanceId, String businessNo, String title,
                                 String applicantId, String applicantName, String assignee,
                                 List<String> candidateUserIds, List<String> candidateGroups) {
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("taskId", taskId);
            body.put("instanceId", instanceId);
            body.put("businessNo", businessNo);
            body.put("title", title);
            body.put("applicantId", applicantId);
            body.put("applicantName", applicantName);
            body.put("assignee", assignee);
            body.put("candidateUserIds", candidateUserIds);
            body.put("candidateGroups", candidateGroups);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("X-Callback-Key", callbackKey);
            restTemplate.postForObject(baseUrl + "/api/internal/notify/approval-todo",
                    new HttpEntity<>(body, headers), String.class);
            log.info("审批待办通知已发送 taskId={} businessNo={}", taskId, businessNo);
        } catch (Exception e) {
            log.error("审批待办通知发送失败 taskId={} businessNo={}", taskId, businessNo, e);
        }
    }
}
