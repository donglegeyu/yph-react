package com.material.server.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

/** 常规采购申请创建/编辑入参（明细/附件随单整存整取） */
@Data
public class PurchaseApplicationCreateDTO {

    private String name;

    private Long companyId;

    private String companyName;

    private Long departmentId;

    private String departmentName;

    private String purchaseMode;

    /** 期望交付时间 yyyy-MM-dd */
    private String expectDate;

    /** 预算类型 in/out */
    private String budgetType;

    private BigDecimal budgetAmount;

    private String contactPerson;

    private String contactPhone;

    /** 采购形式 self/central */
    private String purchaseForm;

    private String receiveAddress;

    private String detailAddress;

    private String purchaseType;

    private String engineeringRatio;

    /** 业务备注 */
    private String remark;

    /** 申请信息备注（审批备注） */
    private String applyRemark;

    private List<DetailDTO> details;

    private List<AttachmentDTO> attachments;

    @Data
    public static class DetailDTO {
        private String goodsCode;
        private String goodsName;
        private String category;
        private String spec;
        private BigDecimal quantity;
    }

    @Data
    public static class AttachmentDTO {
        private String name;
        private String url;
        /** 上传时间 yyyy-MM-dd HH:mm:ss */
        private String uploadTime;
    }
}
