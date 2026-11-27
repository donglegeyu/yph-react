package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.material.server.annotation.RequirePerm;
import com.material.server.common.PageResult;
import com.material.server.common.Result;
import com.material.server.entity.SysGrant;
import com.material.server.entity.SysRole;
import com.material.server.mapper.SysGrantMapper;
import com.material.server.mapper.SysRoleMapper;
import com.material.server.service.PermissionService;
import com.material.server.service.SysGrantService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 授权主体泛化（部门挂角色，方案 V2.1 §4.3）。
 *
 * 权限码复用用户管理页四件套（入口在该页内，授权语义一致）：
 * 新增 api:user-management:create / 编辑 api:user-management:update / 删除 api:user-management:delete。
 * 列表仅需登录（与 sys-users 列表口径一致）。
 * 写操作后 evictAll 立即失效权限缓存（否则部门成员最长 60s 后生效）。
 */
@RestController
@RequestMapping("/api/sys-grants")
@RequiredArgsConstructor
public class SysGrantController {

    private final SysGrantService sysGrantService;
    private final SysGrantMapper sysGrantMapper;
    private final SysRoleMapper sysRoleMapper;
    private final PermissionService permissionService;

    /** GET /api/sys-grants?principalType=DEPT&principalId=2&pageNum=1&pageSize=20 */
    @GetMapping
    public Result<PageResult<SysGrant>> list(
            @RequestParam(required = false) String principalType,
            @RequestParam(required = false) Long principalId,
            @RequestParam(required = false) Long roleId,
            @RequestParam(required = false) Integer enabled,
            @RequestParam(defaultValue = "1") Integer pageNum,
            @RequestParam(defaultValue = "20") Integer pageSize) {
        LambdaQueryWrapper<SysGrant> query = new LambdaQueryWrapper<>();
        query.eq(principalType != null && !principalType.isBlank(), SysGrant::getPrincipalType, principalType)
                .eq(principalId != null, SysGrant::getPrincipalId, principalId)
                .eq(roleId != null, SysGrant::getRoleId, roleId)
                .eq(enabled != null, SysGrant::getEnabled, enabled)
                .orderByDesc(SysGrant::getCreateTime);
        Page<SysGrant> page = new Page<>(pageNum, pageSize);
        sysGrantService.page(page, query);
        return Result.success(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    /** 新增挂角色（同主体+同角色重复挂载直接报错） */
    @PostMapping
    @RequirePerm("api:user-management:create")
    public Result<Void> create(@RequestBody SysGrant grant) {
        if (grant.getPrincipalType() == null || grant.getPrincipalType().isBlank()
                || grant.getPrincipalId() == null || grant.getRoleId() == null) {
            return Result.error("主体类型、主体ID、角色ID必填");
        }
        if (!"DEPT".equals(grant.getPrincipalType())) {
            // 过渡期只开放 DEPT（GROUP 随 P3 用户组落地，USER 直挂仍走 sys_user_role）
            return Result.error("当前仅支持部门挂角色（principalType=DEPT）");
        }
        if (sysRoleMapper.selectById(grant.getRoleId()) == null) {
            return Result.error("角色不存在");
        }
        // 物理清理同键历史行（含逻辑删除），避免 uk_grant_principal_role 1062 冲突
        sysGrantMapper.physicalDeleteByKey(grant.getPrincipalType(), grant.getPrincipalId(), grant.getRoleId());
        grant.setId(null);
        if (grant.getEnabled() == null) {
            grant.setEnabled(1);
        }
        sysGrantService.save(grant);
        permissionService.evictAll();
        return Result.success(null);
    }

    /** 编辑（角色/生效状态/备注） */
    @PutMapping("/{id}")
    @RequirePerm("api:user-management:update")
    public Result<Void> update(@PathVariable Long id, @RequestBody SysGrant body) {
        SysGrant grant = sysGrantService.getById(id);
        if (grant == null) {
            return Result.error("授权记录不存在");
        }
        if (body.getRoleId() != null && !body.getRoleId().equals(grant.getRoleId())) {
            if (sysRoleMapper.selectById(body.getRoleId()) == null) {
                return Result.error("角色不存在");
            }
            // 换角色 = 清理旧唯一键、改主体目标键后更新
            sysGrantMapper.physicalDeleteByKey(grant.getPrincipalType(), grant.getPrincipalId(), body.getRoleId());
            sysGrantMapper.physicalDeleteById(id);
            SysGrant fresh = new SysGrant();
            fresh.setPrincipalType(grant.getPrincipalType());
            fresh.setPrincipalId(grant.getPrincipalId());
            fresh.setRoleId(body.getRoleId());
            fresh.setEnabled(body.getEnabled() != null ? body.getEnabled() : grant.getEnabled());
            fresh.setRemark(body.getRemark() != null ? body.getRemark() : grant.getRemark());
            sysGrantService.save(fresh);
        } else {
            if (body.getEnabled() != null) {
                grant.setEnabled(body.getEnabled());
            }
            if (body.getRemark() != null) {
                grant.setRemark(body.getRemark());
            }
            sysGrantService.updateById(grant);
        }
        permissionService.evictAll();
        return Result.success(null);
    }

    /** 删除（物理删，见 SysGrantMapper 注释） */
    @DeleteMapping("/{id}")
    @RequirePerm("api:user-management:delete")
    public Result<Void> delete(@PathVariable Long id) {
        sysGrantMapper.physicalDeleteById(id);
        permissionService.evictAll();
        return Result.success(null);
    }

    /** GET /api/sys-grants/{principalType}/{principalId}/roles — 某主体已挂角色（含角色名，供前端 tag 展示） */
    @GetMapping("/{principalType}/{principalId}/roles")
    public Result<java.util.List<Map<String, Object>>> listPrincipalRoles(
            @PathVariable String principalType,
            @PathVariable Long principalId) {
        LambdaQueryWrapper<SysGrant> query = new LambdaQueryWrapper<>();
        query.eq(SysGrant::getPrincipalType, principalType)
                .eq(SysGrant::getPrincipalId, principalId)
                .orderByDesc(SysGrant::getCreateTime);
        var grants = sysGrantService.list(query);
        var roleIds = grants.stream().map(SysGrant::getRoleId).distinct().toList();
        Map<Long, String> roleNames = roleIds.isEmpty() ? Map.of()
                : sysRoleMapper.selectBatchIds(roleIds).stream()
                        .collect(java.util.stream.Collectors.toMap(SysRole::getId, SysRole::getRoleName));
        var list = grants.stream().map(g -> Map.<String, Object>of(
                "id", g.getId(),
                "roleId", g.getRoleId(),
                "roleName", roleNames.getOrDefault(g.getRoleId(), String.valueOf(g.getRoleId())),
                "enabled", g.getEnabled() != null && g.getEnabled() == 1,
                "remark", g.getRemark() == null ? "" : g.getRemark()
        )).toList();
        return Result.success(list);
    }
}
