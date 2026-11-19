package com.material.server.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.material.server.auth.UserContext;
import com.material.server.entity.SysAuditLog;
import com.material.server.mapper.SysAuditLogMapper;
import com.material.server.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.LocalDateTime;

/**
 * 审计日志实现（V2.1 §8.2）。写入失败仅 warn，不影响主流程。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditServiceImpl implements AuditService {

    private final SysAuditLogMapper auditLogMapper;
    private final ObjectMapper objectMapper;

    @Override
    public void logLogin(Long operatorId, String operatorName, boolean success, String ip, String detail) {
        save("AUTH_LOGIN", operatorId, operatorName, null,
                "login:" + operatorName, detail, success ? "SUCCESS" : "FAIL", ip);
    }

    @Override
    public void logAuthzChange(String category, Long domainId, String target, Object detail) {
        UserContext.JwtUser op = UserContext.get();
        save(category,
                op == null ? null : op.userId(),
                op == null ? null : op.username(),
                domainId,
                target,
                detail,
                "SUCCESS",
                currentIp());
    }

    private void save(String category, Long operatorId, String operatorName, Long domainId,
                      String target, Object detail, String result, String ip) {
        try {
            SysAuditLog entity = new SysAuditLog();
            entity.setCategory(category);
            entity.setOperatorId(operatorId);
            entity.setOperatorName(operatorName);
            entity.setDomainId(domainId);
            entity.setTarget(truncate(target, 255));
            entity.setDetail(toJson(detail));
            entity.setIp(truncate(ip, 64));
            entity.setResult(result);
            entity.setCreatedAt(LocalDateTime.now());
            auditLogMapper.insert(entity);
        } catch (Exception e) {
            log.warn("审计日志写入失败: category={}, target={}, err={}", category, target, e.getMessage());
        }
    }

    private String toJson(Object detail) {
        if (detail == null) {
            return null;
        }
        try {
            // JSON 列要求合法 JSON 文本，字符串也必须序列化（"登录成功" → "\"登录成功\""）
            String json = objectMapper.writeValueAsString(detail);
            return truncate(json, 10000);
        } catch (Exception e) {
            return null;
        }
    }

    private String truncate(String s, int max) {
        if (s == null || s.length() <= max) {
            return s;
        }
        return s.substring(0, max);
    }

    private String currentIp() {
        try {
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attrs != null) {
                HttpServletRequest req = attrs.getRequest();
                String xff = req.getHeader("X-Forwarded-For");
                if (xff != null && !xff.isBlank()) {
                    return xff.split(",")[0].trim();
                }
                return req.getRemoteAddr();
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
