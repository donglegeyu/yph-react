package com.material.server.vo;

import com.material.server.entity.PurchaseApplicationAttachment;
import com.material.server.entity.PurchaseApplicationDetail;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** 常规采购申请 VO（列表不装 details/attachments，详情接口才填充） */
@Data
public class PurchaseApplicationVO {

    private Long id;

    private String applicationNo;

    private String status;

    private String name;

    private Long companyId;

    private String companyName;

    private Long departmentId;

    private String departmentName;

    private String purchaseMode;

    private LocalDate expectDate;

    private String budgetType;

    private BigDecimal budgetAmount;

    private String contactPerson;

    private String contactPhone;

    private String purchaseForm;

    private String receiveAddress;

    private String detailAddress;

    private String purchaseType;

    private String engineeringRatio;

    private String remark;

    private String applyRemark;

    private String applicant;

    private String applicantAccount;

    private Long applicantUserId;

    private LocalDate applyTime;

    private String approvalInstanceId;

    private String rejectReason;

    private String lastModifiedBy;

    private String lastModifiedByAccount;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    private List<PurchaseApplicationDetail> details;

    private List<PurchaseApplicationAttachment> attachments;
}
