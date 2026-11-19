package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 权限点（V2.1 §4.4：PAGE 页面入口 / API 接口操作，从 nav_menu 只读生成）
 */
@Data
@TableName("sys_permission")
public class SysPermission {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 权限码：page:{menu_key} / api:{menu_key}:{action} */
    private String code;

    /** 类型：PAGE / API */
    private String type;

    /** 父权限点（API 挂在所属 PAGE 下） */
    private Long parentId;

    /** 菜单路径快照 */
    private String menuPath;

    /** 来源 nav_menu.id（只读回链） */
    private Long sourceId;

    /** 显示名 */
    private String label;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;
}
