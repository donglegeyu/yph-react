package com.material.server.dto;

import lombok.Data;

import java.util.List;

/**
 * 部门维度权限详情（权限查询页「按部门查」）。
 * 语义：部门被授予的角色（sys_grant principalType=DEPT）及其权限概要与聚合。
 */
@Data
public class DeptPermissionVO {
    private Long deptId;
    private String deptName;
    private String deptCode;
    private Integer status;

    /** 授权角色列表（每角色权限概要） */
    private List<GrantedRole> roles;
    /** 聚合菜单树（所有授权角色的菜单并集，只含目录/菜单） */
    private List<UserPermissionVO.MenuNode> menus;
    /** 聚合权限标识（并集） */
    private List<String> permissions;
    /** 聚合数据范围（取角色中范围最大者） */
    private UserPermissionVO.DataScopeInfo dataScope;

    @Data
    public static class GrantedRole {
        private Long id;
        private String roleName;
        private String roleCode;
        private Integer status;
        private Integer dataScope;
        private String scopeDescription;
        private Integer menuCount;
        private Integer permCount;
        private List<String> permissions;
    }
}
