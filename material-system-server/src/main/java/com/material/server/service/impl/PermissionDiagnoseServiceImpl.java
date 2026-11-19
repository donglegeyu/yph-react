package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.common.BusinessException;
import com.material.server.dto.PermissionDiagnoseVO;
import com.material.server.entity.*;
import com.material.server.mapper.*;
import com.material.server.service.PermissionDiagnoseService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PermissionDiagnoseServiceImpl implements PermissionDiagnoseService {

    private final SysUserMapper sysUserMapper;
    private final SysDomainMapper sysDomainMapper;
    private final SysUserDomainMapper sysUserDomainMapper;
    private final SysDomainMenuMapper sysDomainMenuMapper;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final SysRoleMapper sysRoleMapper;
    private final SysRoleMenuMapper sysRoleMenuMapper;
    private final NavMenuMapper navMenuMapper;

    @Override
    public PermissionDiagnoseVO diagnose(Long userId, Long domainId) {
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null) {
            throw new BusinessException(404, "用户不存在");
        }
        SysDomain domain = sysDomainMapper.selectById(domainId);
        if (domain == null) {
            throw new BusinessException(404, "域不存在");
        }

        PermissionDiagnoseVO vo = new PermissionDiagnoseVO();

        PermissionDiagnoseVO.UserInfo userInfo = new PermissionDiagnoseVO.UserInfo();
        userInfo.setId(user.getId());
        userInfo.setUsername(user.getUsername());
        userInfo.setNickname(user.getNickname());
        userInfo.setUserType(user.getUserType());
        vo.setUser(userInfo);

        PermissionDiagnoseVO.DomainInfo domainInfo = new PermissionDiagnoseVO.DomainInfo();
        domainInfo.setId(domain.getId());
        domainInfo.setName(domain.getDomainName());
        vo.setDomain(domainInfo);

        boolean platform = "PLATFORM".equals(user.getUserType());
        vo.setPlatform(platform);

        // 1. 门禁卡（P3 临时授权：过期门禁卡视为未持有）
        Long held = sysUserDomainMapper.selectCount(new LambdaQueryWrapper<SysUserDomain>()
                .eq(SysUserDomain::getUserId, userId)
                .eq(SysUserDomain::getDomainId, domainId)
                .and(w -> w.isNull(SysUserDomain::getExpireAt).or().gt(SysUserDomain::getExpireAt, LocalDateTime.now())));
        PermissionDiagnoseVO.GateCard gateCard = new PermissionDiagnoseVO.GateCard();
        gateCard.setHeld(held != null && held > 0);
        gateCard.setMessage(gateCard.isHeld()
                ? "已持有门禁卡，可进入该域"
                : "未持有门禁卡（sys_user_domain 无记录）：用户根本进不了该域，其余配置全部无效。请先在用户管理页分配该域");
        vo.setGateCard(gateCard);

        // 2. 域陈列（货架）
        List<SysDomainMenu> domainMenus = sysDomainMenuMapper.selectList(
                new LambdaQueryWrapper<SysDomainMenu>().eq(SysDomainMenu::getDomainId, domainId));
        Map<Long, SysDomainMenu> shelfMap = domainMenus.stream()
                .collect(Collectors.toMap(SysDomainMenu::getMenuId, Function.identity(), (a, b) -> a));
        Set<Long> shelfIds = shelfMap.keySet();

        // 3. 角色额度：先聚合 (roleId -> menuIds)，navMap 算好后再组装展示对象
        List<SysUserRole> userRoles = sysUserRoleMapper.selectList(
                new LambdaQueryWrapper<SysUserRole>().eq(SysUserRole::getUserId, userId));
        Map<Long, SysRole> roleMap = Collections.emptyMap();
        Map<Long, Set<Long>> menusByRole = Collections.emptyMap();
        Set<Long> quotaIds = new HashSet<>();
        if (!userRoles.isEmpty()) {
            List<Long> roleIds = userRoles.stream().map(SysUserRole::getRoleId).toList();
            roleMap = sysRoleMapper.selectBatchIds(roleIds).stream()
                    .collect(Collectors.toMap(SysRole::getId, Function.identity()));
            List<SysRoleMenu> roleMenus = sysRoleMenuMapper.selectList(
                    new LambdaQueryWrapper<SysRoleMenu>().in(SysRoleMenu::getRoleId, roleIds));
            menusByRole = roleMenus.stream()
                    .collect(Collectors.groupingBy(SysRoleMenu::getRoleId,
                            Collectors.mapping(SysRoleMenu::getMenuId, Collectors.toSet())));
            for (Long roleId : roleIds) {
                if (roleMap.containsKey(roleId)) {
                    quotaIds.addAll(menusByRole.getOrDefault(roleId, Collections.emptySet()));
                }
            }
        }

        // 4. 菜单名称映射（货架 ∪ 额度）
        Set<Long> allMenuIds = new HashSet<>(shelfIds);
        allMenuIds.addAll(quotaIds);
        Map<Long, NavMenu> navMap = allMenuIds.isEmpty() ? Collections.emptyMap()
                : navMenuMapper.selectBatchIds(allMenuIds).stream()
                        .collect(Collectors.toMap(NavMenu::getId, Function.identity()));

        List<PermissionDiagnoseVO.RoleQuota> roleQuotas = new ArrayList<>();
        for (Map.Entry<Long, Set<Long>> entry : menusByRole.entrySet()) {
            SysRole role = roleMap.get(entry.getKey());
            if (role == null) {
                continue;
            }
            PermissionDiagnoseVO.RoleQuota quota = new PermissionDiagnoseVO.RoleQuota();
            quota.setRoleId(role.getId());
            quota.setRoleName(role.getRoleName());
            quota.setMenus(toMenuItems(entry.getValue(), shelfMap, navMap));
            roleQuotas.add(quota);
        }
        vo.setRoleQuotas(roleQuotas);

        // 5. 交集 = 实际可见；PLATFORM 短路：可见 = 域全量
        Set<Long> visibleIds;
        if (platform) {
            visibleIds = shelfIds;
        } else if (!gateCard.isHeld()) {
            visibleIds = Collections.emptySet();
        } else {
            visibleIds = new HashSet<>(shelfIds);
            visibleIds.retainAll(quotaIds);
        }

        vo.setDomainMenus(toMenuItems(shelfIds, shelfMap, navMap));
        vo.setVisibleMenus(toMenuItems(visibleIds, shelfMap, navMap));

        // 6. 双向差异（仅非超管有意义）
        PermissionDiagnoseVO.Diff diff = new PermissionDiagnoseVO.Diff();
        if (platform) {
            diff.setOnShelfNoQuota(List.of());
            diff.setHasQuotaNoShelf(List.of());
            diff.setMessage("平台超管（user_type=PLATFORM）短路角色额度：域摆什么看什么。若看不到菜单，检查该域的陈列配置（sys_domain_menu）");
        } else {
            Set<Long> noQuota = new HashSet<>(shelfIds);
            noQuota.removeAll(quotaIds);
            Set<Long> noShelf = new HashSet<>(quotaIds);
            noShelf.removeAll(shelfIds);
            diff.setOnShelfNoQuota(toMenuItems(noQuota, shelfMap, navMap));
            diff.setHasQuotaNoShelf(toMenuItems(noShelf, shelfMap, navMap));
            diff.setMessage(buildDiffMessage(gateCard.isHeld(), noQuota, noShelf, visibleIds.size()));
        }
        vo.setDiff(diff);

        return vo;
    }

    /** 转菜单项：展示名域定制优先（customLabel），回退 nav_menu.label */
    private List<PermissionDiagnoseVO.MenuItem> toMenuItems(Set<Long> menuIds,
                                                            Map<Long, SysDomainMenu> shelfMap,
                                                            Map<Long, NavMenu> navMap) {
        List<PermissionDiagnoseVO.MenuItem> items = new ArrayList<>();
        for (Long menuId : menuIds) {
            PermissionDiagnoseVO.MenuItem item = new PermissionDiagnoseVO.MenuItem();
            item.setMenuId(menuId);
            NavMenu nav = navMap.get(menuId);
            if (nav != null) {
                item.setKey(nav.getKey());
                item.setPath(nav.getPath());
            }
            SysDomainMenu shelf = shelfMap.get(menuId);
            String name = shelf != null && shelf.getCustomLabel() != null && !shelf.getCustomLabel().isEmpty()
                    ? shelf.getCustomLabel()
                    : (nav != null ? nav.getLabel() : "#" + menuId);
            item.setName(name);
            item.setSort(shelf != null ? shelf.getSort() : null);
            items.add(item);
        }
        items.sort(Comparator.comparing(PermissionDiagnoseVO.MenuItem::getMenuId));
        return items;
    }

    private String buildDiffMessage(boolean gateHeld, Set<Long> noQuota, Set<Long> noShelf, int visibleCount) {
        if (!gateHeld) {
            return "未持有门禁卡，该域下任何菜单都不可见。先解决门禁卡，再看货架与额度";
        }
        if (visibleCount == 0 && noQuota.isEmpty() && noShelf.isEmpty()) {
            return "该域没有陈列任何菜单（sys_domain_menu 为空），货架是空的。请到域管理页挂载菜单";
        }
        StringBuilder sb = new StringBuilder();
        sb.append("实际可见 ").append(visibleCount).append(" 个菜单。");
        if (!noQuota.isEmpty()) {
            sb.append("有货没额度 ").append(noQuota.size())
              .append(" 个（域摆了但角色额度没批，去角色管理页勾选）；");
        }
        if (!noShelf.isEmpty()) {
            sb.append("有额度没货架 ").append(noShelf.size())
              .append(" 个（角色批了但域没摆，去域管理页挂载）；");
        }
        if (noQuota.isEmpty() && noShelf.isEmpty()) {
            sb.append("双向无差异，配置一致");
        }
        return sb.toString();
    }
}
