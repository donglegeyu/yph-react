package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("construction_application")
public class ConstructionApplication {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String applicationNo;

    private String constructionName;

    private String content;

    private String status;

    private BigDecimal quantity;

    private BigDecimal budget;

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
