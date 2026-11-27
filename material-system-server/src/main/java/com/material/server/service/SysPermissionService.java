package com.material.server.service;

import com.material.server.dto.DeptPermissionVO;
import com.material.server.dto.RolePermissionVO;
import com.material.server.dto.UserPermissionVO;

public interface SysPermissionService {

    UserPermissionVO getUserPermissions(Long userId);

    RolePermissionVO getRolePermissions(Long roleId);

    DeptPermissionVO getDeptPermissions(Long deptId);
}
