package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("sys_user_domain")
public class SysUserDomain {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;

    private Long domainId;

    private LocalDateTime createTime;

    /** 授权时间（P3 临时授权：申请通过/分配生效时间） */
    private LocalDateTime grantedAt;

    /** 到期时间（null=永久；P3 临时授权最长 30 天，到期由 TempGrantRecycleJob 回收） */
    private LocalDateTime expireAt;
}
