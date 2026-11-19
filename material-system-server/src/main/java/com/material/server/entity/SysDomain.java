package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("sys_domain")
public class SysDomain {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String domainKey;

    private String domainName;

    private String description;

    private Integer isDefault;

    private Integer status;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;

    /** P3 临时授权：当前用户该域门禁卡到期时间（仅 /users/{userId}/domains 按用户查询时填充，非表字段） */
    @TableField(exist = false)
    private LocalDateTime expireAt;
}
