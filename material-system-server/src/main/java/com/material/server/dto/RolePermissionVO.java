package com.material.server.dto;

import lombok.Data;

import java.util.List;

/**
 * 角色维度权限详情（权限查询页「按角色查」）。
 * 复用 UserPermissionVO.MenuNode / DataScopeInfo，前端类型保持一致。
 */
@Data
public class RolePermissionVO {
    private Long roleId;
    private String roleName;
    private String roleCode;
    private Integer status;
    /** 角色类型：SYSTEM 系统内置 / CUSTOM 业务角色 */
    private String type;

    private List<UserPermissionVO.MenuNode> menus;
    private List<String> permissions;
    private UserPermissionVO.DataScopeInfo dataScope;
}
