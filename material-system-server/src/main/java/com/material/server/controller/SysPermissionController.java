package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.auth.UserContext;
import com.material.server.common.Result;
import com.material.server.dto.DeptPermissionVO;
import com.material.server.dto.RolePermissionVO;
import com.material.server.dto.UserPermissionVO;
import com.material.server.entity.*;
import com.material.server.mapper.SysDomainMapper;
import com.material.server.mapper.SysUserDomainMapper;
import com.material.server.mapper.SysUserMapper;
import com.material.server.service.NavMenuService;
import com.material.server.service.PermissionService;
import com.material.server.service.SysDomainMenuService;
import com.material.server.service.SysDomainService;
import com.material.server.service.SysPermissionService;
import com.material.server.service.SysUserService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/sys")
@RequiredArgsConstructor
public class SysPermissionController {

    private final SysUserService sysUserService;
    private final SysDomainService sysDomainService;
    private final SysDomainMenuService sysDomainMenuService;
    private final SysUserDomainMapper sysUserDomainMapper;
    private final SysDomainMapper sysDomainMapper;
    private final SysUserMapper sysUserMapper;
    private final NavMenuService navMenuService;
    private final SysPermissionService sysPermissionService;
    private final PermissionService permissionService;

    /**
     * 当前登录用户的权限点集合（额度轨 ∪ 显式授权，PLATFORM 直通 *）。
     * 前端路由守卫与按钮显隐派生的数据源（V2.1 §10）。
     */
    @GetMapping("/me/permissions")
    public Result<Set<String>> myPermissions() {
        UserContext.JwtUser user = UserContext.get();
        if (user == null || user.userId() == null) {
            return Result.error(401, "未登录");
        }
        return Result.success(permissionService.resolvePerms(user.userId()));
    }

    @GetMapping("/users/{id}/permissions")
    public Map<String, Object> getUserPermissions(@PathVariable Long id) {
        Map<String, Object> result = new HashMap<>();

        // 基础信息
        SysUser user = sysUserService.getById(id);
        result.put("user", user);

        // 关联域
        List<SysDomain> domains = sysDomainService.getByUserId(id);
        result.put("domains", domains);

        // 域维度菜单（保留原有逻辑）
        Set<Long> allMenuIds = new HashSet<>();
        for (SysDomain domain : domains) {
            List<SysDomainMenu> domainMenus = sysDomainMenuService.getByDomainId(domain.getId());
            for (SysDomainMenu dm : domainMenus) {
                allMenuIds.add(dm.getMenuId());
            }
        }
        List<?> menuTree = navMenuService.getTreeList();
        result.put("menuTree", menuTree);

        // RBAC 权限聚合（角色 + 菜单权限 + 按钮标识 + 数据范围）
        UserPermissionVO rbac = sysPermissionService.getUserPermissions(id);
        result.put("rbac", rbac);

        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", result);
        return response;
    }

    /**
     * 角色维度权限详情（权限查询页「按角色查」）：角色信息 + 菜单树 + 权限标识 + 数据范围。
     */
    @GetMapping("/roles/{id}/permissions")
    public Result<RolePermissionVO> getRolePermissions(@PathVariable Long id) {
        RolePermissionVO vo = sysPermissionService.getRolePermissions(id);
        if (vo == null) {
            return Result.error(404, "角色不存在");
        }
        return Result.success(vo);
    }

    /**
     * 部门维度权限详情（权限查询页「按部门查」）：
     * 部门信息 + sys_grant(DEPT) 授权角色列表（每角色权限概要）+ 聚合菜单/权限标识/数据范围。
     */
    @GetMapping("/depts/{id}/permissions")
    public Result<DeptPermissionVO> getDeptPermissions(@PathVariable Long id) {
        DeptPermissionVO vo = sysPermissionService.getDeptPermissions(id);
        if (vo == null) {
            return Result.error(404, "部门不存在");
        }
        return Result.success(vo);
    }

    @GetMapping("/domains/{id}/users")
    public Map<String, Object> getDomainUsers(@PathVariable Long id) {
        Map<String, Object> result = new HashMap<>();

        SysDomain domain = sysDomainService.getById(id);
        result.put("domain", domain);

        LambdaQueryWrapper<SysUserDomain> query = new LambdaQueryWrapper<>();
        query.eq(SysUserDomain::getDomainId, id)
                // P3 临时授权：过期门禁卡不计入域用户清单
                .and(w -> w.isNull(SysUserDomain::getExpireAt).or().gt(SysUserDomain::getExpireAt, LocalDateTime.now()));
        List<SysUserDomain> userDomains = sysUserDomainMapper.selectList(query);

        if (!userDomains.isEmpty()) {
            List<Long> userIds = userDomains.stream()
                    .map(SysUserDomain::getUserId)
                    .toList();
            List<SysUser> users = sysUserMapper.selectBatchIds(userIds);
            result.put("users", users);
        } else {
            result.put("users", List.of());
        }

        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", result);
        return response;
    }
}
