package com.material.server.job;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.entity.SysUserDomain;
import com.material.server.mapper.SysUserDomainMapper;
import com.material.server.service.AuditService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 临时授权到期回收 Job（P3，方案 V2.1 §14 决策#5：临时授权最长 30 天）。
 * 每日 0:10 删除过期的 sys_user_domain 门禁卡，逐条写授权变更审计。
 * 单容器部署无并发问题；未来多实例需加分布式锁。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TempGrantRecycleJob {

    private final SysUserDomainMapper sysUserDomainMapper;
    private final AuditService auditService;

    @Scheduled(cron = "0 10 0 * * ?")
    public void recycleExpired() {
        LocalDateTime now = LocalDateTime.now();
        List<SysUserDomain> expired = sysUserDomainMapper.selectList(
                new LambdaQueryWrapper<SysUserDomain>().lt(SysUserDomain::getExpireAt, now));
        if (expired.isEmpty()) {
            return;
        }
        for (SysUserDomain item : expired) {
            sysUserDomainMapper.deleteById(item.getId());
            auditService.logAuthzChange("AUTHZ_CHANGE", item.getDomainId(),
                    "user:" + item.getUserId(),
                    Map.of("action", "expireRecycle",
                            "type", "tempGrant",
                            "expireAt", String.valueOf(item.getExpireAt())));
        }
        log.info("临时授权回收完成：{} 条过期门禁卡已移除", expired.size());
    }

    /** 启动后 30 秒补跑一次，覆盖容器停机跨过 0:10 的漏跑场景 */
    @Scheduled(initialDelay = 30_000, fixedDelay = Long.MAX_VALUE)
    public void recycleOnStartup() {
        recycleExpired();
    }
}
