package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("sys_role")
public class SysRole {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String roleName;

    private String roleCode;

    private Integer dataScope;

    private Integer sortOrder;

    private Integer status;

    private String remark;

    /** 角色类型：SYSTEM 系统内置 / CUSTOM 业务角色 */
    private String type;

    /** 父角色ID（P3 角色继承，本版建而不用） */
    private Long parentId;

    /** 是否可委托授权：0 否 / 1 是 */
    private Integer canDelegate;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;
}
