package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 常规采购申请附件（随主表整存整取：编辑时删旧插新） */
@Data
@TableName("purchase_application_attachment")
public class PurchaseApplicationAttachment {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long applicationId;

    private String name;

    private String url;

    private LocalDateTime uploadTime;

    private Integer sort;

    private LocalDateTime createTime;
}
