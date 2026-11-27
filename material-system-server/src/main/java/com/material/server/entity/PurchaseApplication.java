package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 常规采购申请单（主表）
 * 明细/附件存子表 purchase_application_detail / purchase_application_attachment
 */
@Data
@TableName("purchase_application")
public class PurchaseApplication {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String applicationNo;

    /** 状态 draft/pending/approved/rejected/cancelled */
    private String status;

    /** 采购申请名称 */
    private String name;

    private Long companyId;

    private String companyName;

    private Long departmentId;

    private String departmentName;

    private String purchaseMode;

    private LocalDate expectDate;

    /** 预算类型 in/out */
    private String budgetType;

    private java.math.BigDecimal budgetAmount;

    private String contactPerson;

    private String contactPhone;

    /** 采购形式 self自采/central集采 */
    private String purchaseForm;

    private String receiveAddress;

    private String detailAddress;

    private String purchaseType;

    /** 工程类占比(%)，字符串存储（前端自由输入） */
    private String engineeringRatio;

    /** 业务备注 */
    private String remark;

    /** 申请信息备注（审批备注） */
    private String applyRemark;

    private String applicant;

    private String applicantAccount;

    /** 申请人系统用户 ID（提交审批时由当前登录人写入，审批结果消息收件人） */
    private Long applicantUserId;

    private LocalDate applyTime;

    /** 审批实例 ID（appr_business_link.process_instance_id），撤回联动与回调对账用 */
    private String approvalInstanceId;

    private String rejectReason;

    private String lastModifiedBy;

    private String lastModifiedByAccount;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;
}
