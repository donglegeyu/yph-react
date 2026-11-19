package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 审计日志（V2.1 §8.2）：授权变更日志 + 登录日志。
 */
@Data
@TableName("sys_audit_log")
public class SysAuditLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 类别：AUTH_LOGIN / AUTHZ_CHANGE / DOMAIN_CONFIG / SENSITIVE_OP */
    private String category;

    private Long operatorId;

    private String operatorName;

    private Long domainId;

    /** 操作对象标识，如 user:zhangsan / role:admin / domain:supply-chain:menus */
    private String target;

    /** 变更详情（JSON 字符串） */
    private String detail;

    private String ip;

    /** SUCCESS / FAIL */
    private String result;

    private LocalDateTime createdAt;
}
