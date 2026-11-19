package com.material.server.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.material.server.annotation.RequirePerm;
import com.material.server.dto.SysUserVO;
import com.material.server.entity.SysUser;
import com.material.server.service.AuditService;
import com.material.server.service.SysUserService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/sys/users")
@RequiredArgsConstructor
public class SysUserController {

    private final SysUserService sysUserService;
    private final AuditService auditService;

    @GetMapping
    public Map<String, Object> page(
            @RequestParam(defaultValue = "1") Integer current,
            @RequestParam(defaultValue = "20") Integer size,
            @RequestParam(required = false) String username,
            @RequestParam(required = false) Integer status,
            @RequestParam(required = false) Long deptId) {
        Page<SysUser> page = new Page<>(current, size);
        IPage<SysUserVO> result = sysUserService.page(page, username, status, deptId);

        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", result.getRecords());
        response.put("total", result.getTotal());
        response.put("current", result.getCurrent());
        response.put("size", result.getSize());
        return response;
    }

    @GetMapping("/{id}")
    public Map<String, Object> detail(@PathVariable Long id) {
        SysUserVO vo = sysUserService.getDetailById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", vo);
        return response;
    }

    @PostMapping
    @RequirePerm("api:user-management:create")
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        SysUser user = new SysUser();
        user.setUsername((String) body.get("username"));
        user.setPassword((String) body.get("password"));
        user.setNickname((String) body.get("nickname"));
        user.setRealName((String) body.get("realName"));
        user.setPhone((String) body.get("phone"));
        user.setEmail((String) body.get("email"));
        user.setStatus(body.get("status") == null ? 1 : ((Number) body.get("status")).intValue());
        Object deptIdObj = body.get("deptId");
        if (deptIdObj != null) {
            user.setDeptId(((Number) deptIdObj).longValue());
        }
        List<Long> roleIds = extractLongList(body.get("roleIds"));
        sysUserService.create(user, roleIds);
        auditService.logAuthzChange("AUTHZ_CHANGE", null, "user:" + user.getUsername(),
                Map.of("action", "create", "roleIds", roleIds == null ? List.of() : roleIds));

        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", user.getId());
        return response;
    }

    @PutMapping("/{id}")
    @RequirePerm("api:user-management:update")
    public Map<String, Object> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        SysUser user = new SysUser();
        user.setUsername((String) body.get("username"));
        user.setPassword((String) body.get("password"));
        user.setNickname((String) body.get("nickname"));
        user.setRealName((String) body.get("realName"));
        user.setPhone((String) body.get("phone"));
        user.setEmail((String) body.get("email"));
        if (body.get("status") != null) {
            user.setStatus(((Number) body.get("status")).intValue());
        }
        Object deptIdObj = body.get("deptId");
        if (deptIdObj != null) {
            user.setDeptId(((Number) deptIdObj).longValue());
        }
        List<Long> roleIds = extractLongList(body.get("roleIds"));
        sysUserService.update(id, user, roleIds);
        auditService.logAuthzChange("AUTHZ_CHANGE", null, "user:" + user.getUsername(),
                Map.of("action", "update", "roleIds", roleIds == null ? List.of() : roleIds));

        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        return response;
    }

    @SuppressWarnings("unchecked")
    private List<Long> extractLongList(Object obj) {
        if (obj == null) return null;
        if (obj instanceof List) {
            List<?> list = (List<?>) obj;
            return list.stream()
                    .filter(java.util.Objects::nonNull)
                    .map(item -> item instanceof Number
                            ? ((Number) item).longValue()
                            : Long.parseLong(String.valueOf(item)))
                    .toList();
        }
        return null;
    }

    @PutMapping("/{id}/status")
    @RequirePerm("api:user-management:update")
    public Map<String, Object> updateStatus(@PathVariable Long id, @RequestBody Map<String, Integer> body) {
        sysUserService.updateStatus(id, body.get("status"));
        auditService.logAuthzChange("AUTHZ_CHANGE", null, "user:" + id,
                Map.of("action", "updateStatus", "status", body.get("status")));
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        return response;
    }

    @PutMapping("/{id}/reset-password")
    @RequirePerm("api:user-management:update")
    public Map<String, Object> resetPassword(@PathVariable Long id) {
        // 返回随机新密码明文（一次性展示，管理员转告用户）；库内仅存 BCrypt 哈希
        String newPassword = sysUserService.resetPassword(id);
        // 审计只记事件，绝不记录密码本身
        auditService.logAuthzChange("SENSITIVE_OP", null, "user:" + id,
                Map.of("action", "resetPassword"));
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", newPassword);
        return response;
    }

    @PutMapping("/{id}/domains")
    @RequirePerm("api:user-management:update")
    public Map<String, Object> assignDomains(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Object raw = body.get("domainIds");
        Long[] domainIds = raw instanceof List<?> list
                ? list.stream().map(v -> Long.valueOf(String.valueOf(v))).toArray(Long[]::new)
                : null;
        Integer expireDays = null;
        Object days = body.get("expireDays");
        if (days != null && !String.valueOf(days).isBlank()) {
            expireDays = Integer.valueOf(String.valueOf(days));
        }
        if (expireDays != null && (expireDays < 1 || expireDays > 30)) {
            Map<String, Object> err = new HashMap<>();
            err.put("code", 400);
            err.put("message", "授权期限仅支持 1-30 天");
            return err;
        }
        sysUserService.assignDomains(id, domainIds, expireDays);
        auditService.logAuthzChange("AUTHZ_CHANGE", null, "user:" + id,
                Map.of("action", "assignDomains", "domainIds", Arrays.toString(domainIds),
                        "expireDays", String.valueOf(expireDays)));
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        return response;
    }

    @GetMapping("/{id}/domains")
    public Map<String, Object> getUserDomains(@PathVariable Long id) {
        List<?> domains = sysUserService.getUserDomains(id);
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", domains);
        return response;
    }
}
