package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** 常规采购申请明细（随主表整存整取：编辑时删旧插新） */
@Data
@TableName("purchase_application_detail")
public class PurchaseApplicationDetail {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long applicationId;

    private String goodsCode;

    private String goodsName;

    private String category;

    private String spec;

    private BigDecimal quantity;

    private Integer sort;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;
}
