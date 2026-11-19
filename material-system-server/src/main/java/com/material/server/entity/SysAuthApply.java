package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 权限自助申请（P3，方案 V2.1 §7「员工自助申请：审批后自动授权」）。
 * 提交后走 approval-server 审批流（businessType=permission_application），
 * 终态回调自动授权：approved → 写 sys_user_domain（临时授权记 expire_at）。
 */
@Data
@TableName("sys_auth_apply")
public class SysAuthApply {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long applicantId;

    /** 申请人账号（冗余展示） */
    private String applicantName;

    /** DOMAIN_ACCESS 进域申请 / ROLE_GRANT 角色申请（P3 预留未启用） */
    private String applyType;

    /** 目标ID（当前仅域ID） */
    private Long targetId;

    /** 目标名称（冗余展示） */
    private String targetName;

    private String reason;

    /** 临时授权天数：null=永久，1-30=临时 */
    private Integer tempDays;

    /** pending / approved / rejected / cancelled */
    private String status;

    private String approvalInstanceId;

    private String rejectComment;

    private LocalDateTime grantTime;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;
}
