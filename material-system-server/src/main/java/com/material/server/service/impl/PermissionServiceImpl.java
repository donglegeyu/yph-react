package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.entity.SysGrant;
import com.material.server.entity.SysPermission;
import com.material.server.entity.SysRoleMenu;
import com.material.server.entity.SysRolePermission;
import com.material.server.entity.SysUser;
import com.material.server.entity.SysUserRole;
import com.material.server.mapper.SysGrantMapper;
import com.material.server.mapper.SysPermissionMapper;
import com.material.server.mapper.SysRoleMenuMapper;
import com.material.server.mapper.SysRolePermissionMapper;
import com.material.server.mapper.SysUserMapper;
import com.material.server.mapper.SysUserRoleMapper;
import com.material.server.service.PermissionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * 权限点实时解析实现。
 *
 * 口径（V2.1 §4.4 双轨）：
 * 1. 额度轨推导：sys_user_role → sys_role_menu → sys_permission(source_id = 菜单id)
 * 2. 显式授权轨：sys_user_role → sys_role_permission → sys_permission
 * 3. 并集；PLATFORM 用户直通 "*"（UserContext.hasPerm 已兼容）
 *
 * 缓存：60s 过期，角色管理页变更授权后最迟 60s 生效，可调 evict 立即失效。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PermissionServiceImpl implements PermissionService {

    private static final long CACHE_TTL_MS = 60_000L;

    private final SysUserMapper sysUserMapper;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final SysRoleMenuMapper sysRoleMenuMapper;
    private final SysRolePermissionMapper sysRolePermissionMapper;
    private final SysPermissionMapper sysPermissionMapper;
    private final SysGrantMapper sysGrantMapper;

    private final Map<Long, CacheEntry> cache = new ConcurrentHashMap<>();

    private record CacheEntry(Set<String> perms, long expireAt) {
    }

    @Override
    public Set<String> resolvePerms(Long userId) {
        if (userId == null) {
            return Collections.emptySet();
        }
        CacheEntry entry = cache.get(userId);
        long now = System.currentTimeMillis();
        if (entry != null && entry.expireAt() > now) {
            return entry.perms();
        }

        Set<String> perms = loadPerms(userId);
        cache.put(userId, new CacheEntry(perms, now + CACHE_TTL_MS));
        return perms;
    }

    private Set<String> loadPerms(Long userId) {
        // 平台超管直通
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null) {
            return Collections.emptySet();
        }
        if ("PLATFORM".equals(user.getUserType())) {
            return Set.of("*");
        }

        // 用户 → 角色：sys_user_role 直挂 ∪ sys_grant 部门挂角色（V2.1 §4.3 泛化授权）
        LambdaQueryWrapper<SysUserRole> urQuery = new LambdaQueryWrapper<>();
        urQuery.eq(SysUserRole::getUserId, userId);
        List<Long> roleIds = sysUserRoleMapper.selectList(urQuery).stream()
                .map(SysUserRole::getRoleId)
                .distinct()
                .collect(Collectors.toList());
        // 部门挂角色：principal_type=DEPT 且 principal_id=用户部门 且 enabled=1，随组织调整自动继承
        if (user.getDeptId() != null) {
            LambdaQueryWrapper<SysGrant> grantQuery = new LambdaQueryWrapper<>();
            grantQuery.eq(SysGrant::getPrincipalType, "DEPT")
                    .eq(SysGrant::getPrincipalId, user.getDeptId())
                    .eq(SysGrant::getEnabled, 1);
            sysGrantMapper.selectList(grantQuery).forEach(g -> {
                if (!roleIds.contains(g.getRoleId())) {
                    roleIds.add(g.getRoleId());
                }
            });
        }
        if (roleIds.isEmpty()) {
            return Collections.emptySet();
        }

        Set<String> perms = new HashSet<>();

        // 轨道 1：额度轨推导（角色勾菜单 ⇒ 该菜单全部权限点）
        LambdaQueryWrapper<SysRoleMenu> rmQuery = new LambdaQueryWrapper<>();
        rmQuery.in(SysRoleMenu::getRoleId, roleIds);
        List<Long> menuIds = sysRoleMenuMapper.selectList(rmQuery).stream()
                .map(SysRoleMenu::getMenuId)
                .distinct()
                .collect(Collectors.toList());
        if (!menuIds.isEmpty()) {
            LambdaQueryWrapper<SysPermission> pQuery = new LambdaQueryWrapper<>();
            pQuery.in(SysPermission::getSourceId, menuIds);
            pQuery.select(SysPermission::getCode);
            sysPermissionMapper.selectList(pQuery).forEach(p -> perms.add(p.getCode()));
        }

        // 轨道 2：显式授权（sys_role_permission）
        LambdaQueryWrapper<SysRolePermission> rpQuery = new LambdaQueryWrapper<>();
        rpQuery.in(SysRolePermission::getRoleId, roleIds);
        List<Long> permIds = sysRolePermissionMapper.selectList(rpQuery).stream()
                .map(SysRolePermission::getPermissionId)
                .distinct()
                .collect(Collectors.toList());
        if (!permIds.isEmpty()) {
            List<SysPermission> explicit = sysPermissionMapper.selectBatchIds(permIds);
            explicit.forEach(p -> perms.add(p.getCode()));
        }

        return perms;
    }

    @Override
    public boolean hasPerm(Long userId, String code) {
        Set<String> perms = resolvePerms(userId);
        return perms.contains("*") || perms.contains(code);
    }

    @Override
    public void evict(Long userId) {
        if (userId != null) {
            cache.remove(userId);
        }
    }

    @Override
    public void evictAll() {
        cache.clear();
    }
}
