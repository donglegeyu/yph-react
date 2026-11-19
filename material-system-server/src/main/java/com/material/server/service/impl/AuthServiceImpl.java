package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.auth.JwtUtils;
import com.material.server.common.BusinessException;
import com.material.server.dto.LoginResult;
import com.material.server.dto.UserPermissionVO;
import com.material.server.entity.SysDept;
import com.material.server.entity.SysUser;
import com.material.server.mapper.SysDeptMapper;
import com.material.server.mapper.SysUserMapper;
import com.material.server.service.AuthService;
import com.material.server.service.PermissionService;
import com.material.server.service.SysPermissionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final SysUserMapper sysUserMapper;
    private final SysDeptMapper sysDeptMapper;
    private final SysPermissionService sysPermissionService;
    private final PermissionService permissionService;
    private final JwtUtils jwtUtils;
    private final PasswordEncoder passwordEncoder;

    @Override
    public LoginResult login(String username, String password, String loginIp) {
        if (username == null || username.isEmpty()) {
            throw new BusinessException(400, "用户名不能为空");
        }
        if (password == null || password.isEmpty()) {
            throw new BusinessException(400, "密码不能为空");
        }

        LambdaQueryWrapper<SysUser> query = new LambdaQueryWrapper<>();
        query.eq(SysUser::getUsername, username);
        query.last("LIMIT 1");
        SysUser user = sysUserMapper.selectOne(query);

        if (user == null) {
            throw new BusinessException(401, "用户名或密码错误");
        }
        if (user.getStatus() != null && user.getStatus() == 0) {
            throw new BusinessException(403, "账号已被停用，请联系管理员");
        }

        // BCrypt 校验；明文兜底（兜底命中即懒迁移为哈希，理论上启动迁移已全部处理）
        boolean matched = passwordEncoder.matches(password, user.getPassword());
        if (!matched && password.equals(user.getPassword())) {
            matched = true;
            SysUser rehash = new SysUser();
            rehash.setId(user.getId());
            rehash.setPassword(passwordEncoder.encode(password));
            sysUserMapper.updateById(rehash);
            log.info("账号 {} 登录时懒迁移：明文密码已 BCrypt 哈希化", username);
        }
        if (!matched) {
            throw new BusinessException(401, "用户名或密码错误");
        }

        SysUser update = new SysUser();
        update.setId(user.getId());
        update.setLastLoginTime(LocalDateTime.now());
        update.setLastLoginIp(loginIp);
        sysUserMapper.updateById(update);

        LoginResult result = new LoginResult();

        List<String> roles = new ArrayList<>();
        UserPermissionVO permission = sysPermissionService.getUserPermissions(user.getId());
        if (permission != null && permission.getRoles() != null) {
            permission.getRoles().forEach(role -> roles.add(role.getRoleCode()));
        }
        // 权限点统一从 PermissionService 解析（额度轨 ∪ 显式授权，PLATFORM → *），与拦截器校验口径一致
        List<String> perms = new ArrayList<>(permissionService.resolvePerms(user.getId()));

        JwtUtils.TokenResult token = jwtUtils.createToken(
                user.getId(), user.getUsername(), user.getDeptId(), user.getUserType(), roles, perms);
        result.setToken(token.token());
        result.setExpiresAt(token.expiresAt());
        result.setRoles(roles);
        result.setPerms(perms);

        result.setId(user.getId());
        result.setUsername(user.getUsername());
        result.setNickname(user.getNickname());
        result.setRealName(user.getRealName());
        result.setDeptId(user.getDeptId());
        result.setPhone(user.getPhone());
        result.setEmail(user.getEmail());
        if (user.getDeptId() != null) {
            SysDept dept = sysDeptMapper.selectById(user.getDeptId());
            if (dept != null) {
                result.setDeptName(dept.getDeptName());
            }
        }
        return result;
    }
}
