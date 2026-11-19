package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("material_application")
public class MaterialApplication {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String applicationNo;

    private String materialName;

    private String spec;

    private String unit;

    private BigDecimal quantity;

    @TableField("material_quantity")
    private BigDecimal materialQuantity;

    private String department;

    private String supplier;

    private String description;

    private String status;

    private String applicant;

    private LocalDateTime applyTime;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;

    /** 数据归属域ID（P2 行条件注入域边界，V47） */
    @TableField(fill = FieldFill.INSERT)
    private Long domainId;

    /** 数据归属部门ID（data_scope 行条件，V47） */
    @TableField(fill = FieldFill.INSERT)
    private Long deptId;

    /** 创建人用户ID（仅本人行条件，V47） */
    @TableField(fill = FieldFill.INSERT)
    private Long createBy;
}
