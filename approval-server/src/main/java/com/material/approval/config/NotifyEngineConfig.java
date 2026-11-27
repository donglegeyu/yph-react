package com.material.approval.config;

import com.material.approval.listener.ApprovalNotifyListener;
import org.flowable.spring.SpringProcessEngineConfiguration;
import org.flowable.spring.boot.ProcessEngineConfigurationConfigurer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.Executor;

/**
 * 审批待办通知配置：
 * 1. 注册全局 TASK_CREATED 监听器（ProcessEngineConfigurationConfigurer，引擎创建期挂载）；
 * 2. @EnableAsync + 独立线程池 approvalNotifyExecutor（NotifyClient 的 @Async 使用，
 *    把通知 HTTP 切出审批事务线程）；
 * 3. 通知总开关 app.notify.enabled（监听器内判断，默认开）。
 */
@Configuration
@EnableAsync
public class NotifyEngineConfig {

    /** 通知专用线程池：队列有界防积压，拒绝时由调用线程执行（不丢通知、不拖审批） */
    @Bean("approvalNotifyExecutor")
    public Executor approvalNotifyExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("approval-notify-");
        executor.setRejectedExecutionHandler(new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }

    /** 把监听器挂到 Flowable 引擎（引擎创建期注册，覆盖后续全部流程实例） */
    @Bean
    public ProcessEngineConfigurationConfigurer approvalNotifyListenerConfigurer(ApprovalNotifyListener listener) {
        return configuration -> configuration.setEventListeners(
                java.util.List.of(listener));
    }
}
