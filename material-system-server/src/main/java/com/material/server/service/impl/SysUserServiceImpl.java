package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.material.server.dto.SysUserVO;
import com.material.server.entity.*;
import com.material.server.mapper.*;
import com.material.server.service.SysUserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SysUserServiceImpl extends ServiceImpl<SysUserMapper, SysUser> implements SysUserService {

    private final SysUserDomainMapper sysUserDomainMapper;
    private final SysDomainMapper sysDomainMapper;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final SysRoleMapper sysRoleMapper;
    private final SysDeptMapper sysDeptMapper;
    private final PasswordEncoder passwordEncoder;

    /** 随机密码字符集：去除 0/O/1/l/I 等易混淆字符 */
    private static final String PASSWORD_CHARS =
            "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    @Override
    public IPage<SysUserVO> page(Page<SysUser> page, String username, Integer status, Long deptId) {
        return pageInternal(page, username, status, deptId, null);
    }

    @Override
    public SysUserVO getDetailById(Long id) {
        if (id == null) return null;
        Page<SysUser> page = new Page<>(1, 1);
        IPage<SysUserVO> voPage = pageInternal(page, null, null, null, id);
        List<SysUserVO> records = voPage.getRecords();
        return records.isEmpty() ? null : records.get(0);
    }

    private IPage<SysUserVO> pageInternal(Page<SysUser> page, String username, Integer status, Long deptId, Long id) {
        LambdaQueryWrapper<SysUser> query = new LambdaQueryWrapper<>();
        if (id != null) {
            query.eq(SysUser::getId, id);
        }
        if (username != null && !username.isEmpty()) {
            query.like(SysUser::getUsername, username);
        }
        if (status != null) {
            query.eq(SysUser::getStatus, status);
        }
        if (deptId != null) {
            // 子树查询：选中节点本身 + ancestors 路径匹配的后代（公司/本部节点无直挂用户，需查子树）
            SysDept node = sysDeptMapper.selectById(deptId);
            if (node != null) {
                String path = node.getAncestors() + "," + node.getId();
                List<Long> deptIds = new ArrayList<>();
                deptIds.add(deptId);
                LambdaQueryWrapper<SysDept> subQuery = new LambdaQueryWrapper<>();
                subQuery.and(w -> w.eq(SysDept::getAncestors, path)
                        .or().likeRight(SysDept::getAncestors, path + ","));
                sysDeptMapper.selectList(subQuery).forEach(d -> deptIds.add(d.getId()));
                query.in(SysUser::getDeptId, deptIds);
            } else {
                query.eq(SysUser::getDeptId, deptId);
            }
        }
        query.orderByDesc(SysUser::getCreateTime);
        IPage<SysUser> userPage = this.baseMapper.selectPage(page, query);
        // MP selectPage 的 total 在本环境不可靠，手动 count（项目惯例，见 CLAUDE.md Controller 模式）
        userPage.setTotal(this.count(query));

        List<SysUser> users = userPage.getRecords();
        IPage<SysUserVO> voPage = userPage.convert(user -> {
            SysUserVO vo = new SysUserVO();
            vo.setId(user.getId());
            vo.setUsername(user.getUsername());
            vo.setNickname(user.getNickname());
            vo.setRealName(user.getRealName());
            vo.setDeptId(user.getDeptId());
            vo.setPhone(user.getPhone());
            vo.setEmail(user.getEmail());
            vo.setStatus(user.getStatus());
            vo.setLastLoginTime(user.getLastLoginTime());
            vo.setLastLoginIp(user.getLastLoginIp());
            vo.setCreateTime(user.getCreateTime());
            vo.setUpdateTime(user.getUpdateTime());
            return vo;
        });

        if (users.isEmpty()) {
            voPage.getRecords().forEach(vo -> {
                vo.setDomains(Collections.emptyList());
                vo.setRoles(Collections.emptyList());
            });
            return voPage;
        }

        List<Long> userIds = users.stream().map(SysUser::getId).collect(Collectors.toList());

        // ---- 部门名称 + 公司(根节点)名称 ----
        List<Long> deptIds = users.stream()
                .map(SysUser::getDeptId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        Map<Long, SysDept> deptIdToEntity;
        if (deptIds.isEmpty()) {
            deptIdToEntity = Collections.emptyMap();
        } else {
            deptIdToEntity = sysDeptMapper.selectBatchIds(deptIds).stream()
                    .collect(Collectors.toMap(SysDept::getId, d -> d));
        }
        // 需要额外查询的祖先部门 ID（ancestors 里的根节点）
        Set<Long> ancestorIds = new HashSet<>();
        for (SysDept d : deptIdToEntity.values()) {
            if (d.getAncestors() != null && !d.getAncestors().isEmpty()) {
                for (String s : d.getAncestors().split(",")) {
                    try {
                        long aid = Long.parseLong(s.trim());
                        if (aid != 0L) ancestorIds.add(aid);
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }
        Map<Long, String> ancestorIdToName;
        if (ancestorIds.isEmpty()) {
            ancestorIdToName = Collections.emptyMap();
        } else {
            ancestorIdToName = sysDeptMapper.selectBatchIds(ancestorIds).stream()
                    .collect(Collectors.toMap(SysDept::getId, SysDept::getDeptName));
        }

        // ---- 关联域 ----
        LambdaQueryWrapper<SysUserDomain> userDomainQuery = new LambdaQueryWrapper<>();
        userDomainQuery.in(SysUserDomain::getUserId, userIds);
        List<SysUserDomain> userDomains = sysUserDomainMapper.selectList(userDomainQuery);
        Map<Long, List<Long>> userIdToDomainIds = userDomains.stream()
                .collect(Collectors.groupingBy(SysUserDomain::getUserId,
                        Collectors.mapping(SysUserDomain::getDomainId, Collectors.toList())));
        List<Long> allDomainIds = userDomains.stream()
                .map(SysUserDomain::getDomainId).distinct().collect(Collectors.toList());
        Map<Long, String> domainIdToName = allDomainIds.isEmpty()
                ? Collections.emptyMap()
                : sysDomainMapper.selectBatchIds(allDomainIds).stream()
                        .collect(Collectors.toMap(SysDomain::getId, SysDomain::getDomainName));

        // ---- 关联角色 ----
        LambdaQueryWrapper<SysUserRole> userRoleQuery = new LambdaQueryWrapper<>();
        userRoleQuery.in(SysUserRole::getUserId, userIds);
        List<SysUserRole> userRoles = sysUserRoleMapper.selectList(userRoleQuery);
        Map<Long, List<Long>> userIdToRoleIds = userRoles.stream()
                .collect(Collectors.groupingBy(SysUserRole::getUserId,
                        Collectors.mapping(SysUserRole::getRoleId, Collectors.toList())));
        List<Long> allRoleIds = userRoles.stream()
                .map(SysUserRole::getRoleId).distinct().collect(Collectors.toList());
        Map<Long, SysRole> roleIdToEntity = allRoleIds.isEmpty()
                ? Collections.emptyMap()
                : sysRoleMapper.selectBatchIds(allRoleIds).stream()
                        .collect(Collectors.toMap(SysRole::getId, r -> r));

        Map<Long, String> finalDomainIdToName = domainIdToName;
        Map<Long, SysRole> finalRoleIdToEntity = roleIdToEntity;
        Map<Long, SysDept> finalDeptIdToEntity = deptIdToEntity;
        Map<Long, String> finalAncestorIdToName = ancestorIdToName;
        voPage.getRecords().forEach(vo -> {
            if (vo.getDeptId() != null) {
                SysDept dept = finalDeptIdToEntity.get(vo.getDeptId());
                if (dept != null) {
                    vo.setDeptName(dept.getDeptName());
                    // 追溯公司：ancestors 的第一个非 0 节点即根部门（公司）
                    String ancestors = dept.getAncestors();
                    if (ancestors != null && !ancestors.isEmpty()) {
                        String[] parts = ancestors.split(",");
                        for (String p : parts) {
                            try {
                                long aid = Long.parseLong(p.trim());
                                if (aid != 0L) {
                                    vo.setCompanyId(aid);
                                    vo.setCompanyName(finalAncestorIdToName.get(aid));
                                    break;
                                }
                            } catch (NumberFormatException ignored) {
                            }
                        }
                    }
                    // 如果部门本身就是根（parent_id=0），它自己就是公司
                    if (vo.getCompanyId() == null && (dept.getParentId() == null || dept.getParentId() == 0L)) {
                        vo.setCompanyId(dept.getId());
                        vo.setCompanyName(dept.getDeptName());
                    }
                }
            }

            List<Long> domainIds = userIdToDomainIds.getOrDefault(vo.getId(), Collections.emptyList());
            vo.setDomains(domainIds.stream()
                    .map(did -> new SysUserVO.DomainBrief(did, finalDomainIdToName.getOrDefault(did, "未知域")))
                    .collect(Collectors.toList()));

            List<Long> roleIds = userIdToRoleIds.getOrDefault(vo.getId(), Collections.emptyList());
            vo.setRoles(roleIds.stream()
                    .map(rid -> {
                        SysRole r = finalRoleIdToEntity.get(rid);
                        return new SysUserVO.RoleBrief(rid,
                                r == null ? "未知角色" : r.getRoleName(),
                                r == null ? "" : r.getRoleCode());
                    })
                    .collect(Collectors.toList()));
        });

        return voPage;
    }

    @Override
    @Transactional
    public SysUser create(SysUser user, List<Long> roleIds) {
        validateDeptIsDepartment(user.getDeptId());
        if (user.getPassword() == null || user.getPassword().isEmpty()) {
            user.setPassword("123123");
        }
        // 等保要求：密码不落明文，统一 BCrypt 哈希后入库
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        save(user);
        replaceUserRoles(user.getId(), roleIds);
        return user;
    }

    @Override
    @Transactional
    public void update(Long id, SysUser user, List<Long> roleIds) {
        validateDeptIsDepartment(user.getDeptId());
        user.setId(id);
        // 密码为空则不更新密码
        if (user.getPassword() != null && user.getPassword().isEmpty()) {
            user.setPassword(null);
        }
        // 传入新密码时哈希后入库
        if (user.getPassword() != null) {
            user.setPassword(passwordEncoder.encode(user.getPassword()));
        }
        updateById(user);
        replaceUserRoles(id, roleIds);
    }

    /** 成员只能挂部门节点（公司节点下须先建部门，如「公司本级」） */
    private void validateDeptIsDepartment(Long deptId) {
        if (deptId == null) {
            return;
        }
        SysDept dept = sysDeptMapper.selectById(deptId);
        if (dept == null) {
            throw new IllegalArgumentException("所属部门不存在");
        }
        if (!"DEPARTMENT".equals(dept.getNodeType())) {
            throw new IllegalArgumentException("成员只能挂在部门下，请选择该公司下的部门（如「公司本级」）");
        }
    }

    private void replaceUserRoles(Long userId, List<Long> roleIds) {
        LambdaQueryWrapper<SysUserRole> query = new LambdaQueryWrapper<>();
        query.eq(SysUserRole::getUserId, userId);
        sysUserRoleMapper.delete(query);
        if (roleIds != null && !roleIds.isEmpty()) {
            roleIds.forEach(rid -> {
                SysUserRole ur = new SysUserRole();
                ur.setUserId(userId);
                ur.setRoleId(rid);
                sysUserRoleMapper.insert(ur);
            });
        }
    }

    @Override
    @Transactional
    public void updateStatus(Long id, Integer status) {
        SysUser user = new SysUser();
        user.setId(id);
        user.setStatus(status);
        updateById(user);
    }

    @Override
    public String resetPassword(Long id) {
        // 随机 8 位：大小写字母 + 数字（去除易混淆字符），管理员一次性转告用户
        StringBuilder sb = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            sb.append(PASSWORD_CHARS.charAt(RANDOM.nextInt(PASSWORD_CHARS.length())));
        }
        String rawPassword = sb.toString();

        SysUser user = new SysUser();
        user.setId(id);
        user.setPassword(passwordEncoder.encode(rawPassword));
        updateById(user);
        return rawPassword;
    }

    @Override
    @Transactional
    public void assignDomains(Long userId, Long[] domainIds, Integer expireDays) {
        // 差量更新：只增删变动项，未变动的有效行保留 granted_at/expire_at（P3 临时授权元数据，全删重建会抹掉）
        LambdaQueryWrapper<SysUserDomain> query = new LambdaQueryWrapper<>();
        query.eq(SysUserDomain::getUserId, userId);
        List<SysUserDomain> existing = sysUserDomainMapper.selectList(query);
        Map<Long, SysUserDomain> existingByDomain = existing.stream()
                .collect(Collectors.toMap(SysUserDomain::getDomainId, d -> d, (a, b) -> a));
        Set<Long> targetIds = domainIds == null
                ? Set.of()
                : new LinkedHashSet<>(Arrays.asList(domainIds));
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime expireAt = expireDays == null ? null : now.plusDays(expireDays);

        List<Long> toRemove = existing.stream()
                .map(SysUserDomain::getDomainId)
                .filter(id -> !targetIds.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            LambdaQueryWrapper<SysUserDomain> delQuery = new LambdaQueryWrapper<>();
            delQuery.eq(SysUserDomain::getUserId, userId).in(SysUserDomain::getDomainId, toRemove);
            sysUserDomainMapper.delete(delQuery);
        }

        for (Long domainId : targetIds) {
            SysUserDomain old = existingByDomain.get(domainId);
            if (old != null && (old.getExpireAt() == null || old.getExpireAt().isAfter(now))) {
                continue;
            }
            if (old != null) {
                // 已过期旧行复活为本次授权
                old.setGrantedAt(now);
                old.setExpireAt(expireAt);
                sysUserDomainMapper.updateById(old);
            } else {
                SysUserDomain userDomain = new SysUserDomain();
                userDomain.setUserId(userId);
                userDomain.setDomainId(domainId);
                userDomain.setGrantedAt(now);
                userDomain.setExpireAt(expireAt);
                sysUserDomainMapper.insert(userDomain);
            }
        }
    }

    @Override
    public List<SysDomain> getUserDomains(Long userId) {
        LambdaQueryWrapper<SysUserDomain> query = new LambdaQueryWrapper<>();
        query.eq(SysUserDomain::getUserId, userId)
                // P3 临时授权：过期门禁卡不可用
                .and(w -> w.isNull(SysUserDomain::getExpireAt).or().gt(SysUserDomain::getExpireAt, LocalDateTime.now()));
        List<SysUserDomain> userDomains = sysUserDomainMapper.selectList(query);

        if (userDomains.isEmpty()) {
            return List.of();
        }

        List<Long> domainIds = userDomains.stream()
                .map(SysUserDomain::getDomainId)
                .collect(Collectors.toList());

        List<SysDomain> domains = sysDomainMapper.selectBatchIds(domainIds);
        // P3 临时授权：透出门禁卡到期时间，前端域切换器展示「剩 N 天」
        Map<Long, LocalDateTime> expireMap = userDomains.stream()
                .filter(u -> u.getExpireAt() != null)
                .collect(Collectors.toMap(SysUserDomain::getDomainId, SysUserDomain::getExpireAt, (a, b) -> a));
        domains.forEach(d -> d.setExpireAt(expireMap.get(d.getId())));
        return domains;
    }
}
