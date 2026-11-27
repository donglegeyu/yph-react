package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.material.server.entity.SysDept;
import com.material.server.entity.SysUser;
import com.material.server.mapper.SysDeptMapper;
import com.material.server.mapper.SysUserMapper;
import com.material.server.service.SysDeptService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SysDeptServiceImpl extends ServiceImpl<SysDeptMapper, SysDept> implements SysDeptService {

    private static final Set<String> NODE_TYPES = Set.of("COMPANY", "DEPARTMENT");
    private static final Set<String> ORG_LEVELS = Set.of("GROUP", "PRO", "PROVINCE", "SUB");

    private final SysUserMapper sysUserMapper;

    @Override
    public List<SysDept> listTree(String deptName, Integer status) {
        LambdaQueryWrapper<SysDept> query = new LambdaQueryWrapper<>();
        if (deptName != null && !deptName.isEmpty()) {
            query.like(SysDept::getDeptName, deptName);
        }
        if (status != null) {
            query.eq(SysDept::getStatus, status);
        }
        query.orderByAsc(SysDept::getSortOrder);
        List<SysDept> all = list(query);

        // 统计每个部门用户数
        LambdaQueryWrapper<SysUser> userQuery = new LambdaQueryWrapper<>();
        userQuery.select(SysUser::getDeptId);
        List<SysUser> users = sysUserMapper.selectList(userQuery);
        Map<Long, Long> userCountMap = users.stream()
                .filter(u -> u.getDeptId() != null)
                .collect(Collectors.groupingBy(SysUser::getDeptId, Collectors.counting()));
        all.forEach(d -> d.setUserCount(userCountMap.getOrDefault(d.getId(), 0L)));

        // 过滤：含子树匹配（若按名称搜索，保留其祖先链）
        List<SysDept> filtered = all;
        if (deptName != null && !deptName.isEmpty()) {
            List<SysDept> matched = all.stream()
                    .filter(d -> d.getDeptName().contains(deptName))
                    .collect(Collectors.toList());
            filtered = new ArrayList<>();
            for (SysDept m : matched) {
                if (!filtered.contains(m)) filtered.add(m);
            }
        }

        return buildTree(filtered);
    }

    @Override
    public List<Map<String, Object>> getDeptChain(Long userId) {
        List<Map<String, Object>> chain = new ArrayList<>();
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null || user.getDeptId() == null) {
            return chain;
        }
        Long curDeptId = user.getDeptId();
        Set<Long> visited = new HashSet<>();
        int level = 1;
        // 沿 parent_id 向上构建部门链；visited 防环，层数上限 20 兜底脏数据
        while (curDeptId != null && curDeptId > 0 && visited.add(curDeptId) && chain.size() < 20) {
            SysDept dept = getById(curDeptId);
            if (dept == null) {
                break;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("deptId", dept.getId());
            item.put("deptName", dept.getDeptName());
            // 节点编码/类型（COMPANY/DEPARTMENT）随快照带出，供审批条件按组织属性走向
            item.put("deptCode", dept.getDeptCode());
            item.put("nodeType", dept.getNodeType());
            // 公司身份标签（GROUP/PRO/PROVINCE/SUB）随快照带出，部门节点为 null（审批侧沿链继承上级公司）
            item.put("orgLevel", dept.getOrgLevel());
            item.put("level", level++);
            item.put("leaderUserId", dept.getLeaderUserId());
            chain.add(item);
            curDeptId = dept.getParentId();
        }
        attachLeaderNames(chain);
        attachRoleSnapshot(chain);
        return chain;
    }

    /** 链元素回填负责人姓名（leaderUserId → leaderUserName，批量查一次；负责人未配置则跳过） */
    private void attachLeaderNames(List<Map<String, Object>> chain) {
        Set<Long> leaderIds = chain.stream()
                .map(item -> (Long) item.get("leaderUserId"))
                .filter(id -> id != null && id > 0)
                .collect(Collectors.toSet());
        if (leaderIds.isEmpty()) {
            return;
        }
        Map<Long, String> nameById = sysUserMapper.selectBatchIds(leaderIds).stream()
                .collect(Collectors.toMap(SysUser::getId, u -> u.getRealName() != null ? u.getRealName() : u.getUsername()));
        for (Map<String, Object> item : chain) {
            Long leaderId = (Long) item.get("leaderUserId");
            String leaderName = leaderId == null ? null : nameById.get(leaderId);
            if (leaderName != null) {
                item.put("leaderUserName", leaderName);
            }
        }
    }

    /**
     * role-in-org：链元素附加角色快照（发起时一次性注入，审批服务运行时零跨库）。
     * - deptRoleCodes：该部门通过 sys_grant(DEPT) 挂的角色 code 列表；
     * - users：该部门成员列表 [{userId, roleCodes:[全局角色 code]}]（sys_user_role 直挂）；
     * - subtreeUsers：该部门及其全部后代部门的成员合并列表（按 userId 去重、角色并集）。
     *   职能部门（如省公司下财务部/采购BP部、集团下总部各部门）不在申请人祖先链上，
     *   跨部门角色解析（省公司财务经理/总部品类经理等）按子树快照匹配。
     * 快照发起后组织/授权调整不影响在途流程（与钉钉一致）。
     */
    private void attachRoleSnapshot(List<Map<String, Object>> chain) {
        if (chain.isEmpty()) {
            return;
        }
        Set<Long> deptIds = chain.stream()
                .map(item -> (Long) item.get("deptId"))
                .collect(Collectors.toSet());
        // 子树范围：链节点 -> 本部门及全部后代部门 id 集合
        Map<Long, Set<Long>> childrenMap = new HashMap<>();
        for (SysDept dept : baseMapper.selectList(null)) {
            if (dept.getParentId() != null) {
                childrenMap.computeIfAbsent(dept.getParentId(), k -> new HashSet<>()).add(dept.getId());
            }
        }
        Map<Long, Set<Long>> subtreeIds = new LinkedHashMap<>();
        Set<Long> allSubtreeDeptIds = new HashSet<>();
        for (Map<String, Object> item : chain) {
            Long deptId = (Long) item.get("deptId");
            Set<Long> ids = new LinkedHashSet<>();
            Set<Long> seen = new HashSet<>();
            Deque<Long> stack = new ArrayDeque<>();
            stack.push(deptId);
            while (!stack.isEmpty()) {
                Long cur = stack.pop();
                if (!seen.add(cur)) {
                    continue;
                }
                ids.add(cur);
                allSubtreeDeptIds.add(cur);
                Set<Long> kids = childrenMap.get(cur);
                if (kids != null) {
                    stack.addAll(kids);
                }
            }
            subtreeIds.put(deptId, ids);
        }
        // 部门挂角色：deptId -> roleCodes（仅链节点本身，保持既有语义）
        Map<Long, Set<String>> deptRoles = new LinkedHashMap<>();
        for (Map<String, Object> row : baseMapper.selectDeptRoleCodes(deptIds)) {
            Long deptId = (Long) row.get("deptId");
            deptRoles.computeIfAbsent(deptId, k -> new HashSet<>())
                    .add(String.valueOf(row.get("roleCode")));
        }
        // 部门成员及全局角色：deptId -> [{userId, roleCodes}]（一次覆盖全部子树部门）
        Map<Long, Map<Long, Map<String, Object>>> usersByDept = new LinkedHashMap<>();
        for (Map<String, Object> row : baseMapper.selectDeptMemberRoles(allSubtreeDeptIds)) {
            Long deptId = (Long) row.get("deptId");
            Long memberUserId = (Long) row.get("userId");
            Map<String, Object> member = usersByDept.computeIfAbsent(deptId, k -> new LinkedHashMap<>())
                    .computeIfAbsent(memberUserId, uid -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("userId", uid);
                        m.put("roleCodes", new ArrayList<String>());
                        return m;
                    });
            Object roleCode = row.get("roleCode");
            if (roleCode != null) {
                @SuppressWarnings("unchecked")
                List<String> codes = (List<String>) member.get("roleCodes");
                codes.add(String.valueOf(roleCode));
            }
        }
        // 组装进链元素（保序）
        for (Map<String, Object> item : chain) {
            Long deptId = (Long) item.get("deptId");
            item.put("deptRoleCodes", new ArrayList<>(deptRoles.getOrDefault(deptId, new HashSet<>())));
            Map<Long, Map<String, Object>> direct = usersByDept.getOrDefault(deptId, new LinkedHashMap<>());
            item.put("users", new ArrayList<>(direct.values()));
            item.put("subtreeUsers", mergeSubtreeUsers(subtreeIds.get(deptId), usersByDept));
        }
    }

    /** 合并子树成员：按 userId 去重、roleCodes 取并集（同一用户在多个子部门只出现一次） */
    private List<Map<String, Object>> mergeSubtreeUsers(Set<Long> subtreeDeptIds,
                                                        Map<Long, Map<Long, Map<String, Object>>> usersByDept) {
        Map<Long, Map<String, Object>> merged = new LinkedHashMap<>();
        for (Long deptId : subtreeDeptIds) {
            Map<Long, Map<String, Object>> deptUsers = usersByDept.get(deptId);
            if (deptUsers == null) {
                continue;
            }
            for (Map.Entry<Long, Map<String, Object>> entry : deptUsers.entrySet()) {
                Map<String, Object> target = merged.computeIfAbsent(entry.getKey(), uid -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("userId", uid);
                    m.put("roleCodes", new ArrayList<String>());
                    return m;
                });
                @SuppressWarnings("unchecked")
                List<String> targetCodes = (List<String>) target.get("roleCodes");
                @SuppressWarnings("unchecked")
                List<String> sourceCodes = (List<String>) entry.getValue().get("roleCodes");
                for (String code : sourceCodes) {
                    if (!targetCodes.contains(code)) {
                        targetCodes.add(code);
                    }
                }
            }
        }
        return new ArrayList<>(merged.values());
    }

    private List<SysDept> buildTree(List<SysDept> list) {
        Map<Long, List<SysDept>> byParent = list.stream()
                .collect(Collectors.groupingBy(d -> d.getParentId() == null ? 0L : d.getParentId()));
        List<SysDept> roots = byParent.getOrDefault(0L, new ArrayList<>());
        roots.sort(Comparator.comparingInt(d -> d.getSortOrder() == null ? 0 : d.getSortOrder()));
        for (SysDept root : list) {
            List<SysDept> children = byParent.get(root.getId());
            if (children != null) {
                children.sort(Comparator.comparingInt(d -> d.getSortOrder() == null ? 0 : d.getSortOrder()));
                root.setChildren(children);
            }
        }
        return roots;
    }

    @Override
    @Transactional
    public SysDept create(SysDept dept) {
        String nodeType = dept.getNodeType() == null || dept.getNodeType().isEmpty()
                ? "DEPARTMENT" : dept.getNodeType();
        if (!NODE_TYPES.contains(nodeType)) {
            throw new IllegalArgumentException("节点类型非法");
        }
        if (dept.getParentId() == null) {
            dept.setParentId(0L);
        }
        validateParent(dept.getParentId(), nodeType);
        applyOrgLevel(nodeType, dept.getOrgLevel());
        dept.setNodeType(nodeType);
        if (!"COMPANY".equals(nodeType)) {
            dept.setOrgLevel(null);
        }
        dept.setAncestors(buildAncestors(dept.getParentId()));
        save(dept);
        // 公司节点自动创建「公司本级」部门承接成员
        if ("COMPANY".equals(nodeType)) {
            createSelfDept(dept);
        }
        return dept;
    }

    @Override
    @Transactional
    public void update(Long id, SysDept dept) {
        SysDept exist = getById(id);
        if (exist == null) {
            throw new IllegalArgumentException("部门不存在");
        }
        // 节点类型不允许变更（公司↔部门互转会破坏树约束）
        String nodeType = dept.getNodeType() == null || dept.getNodeType().isEmpty()
                ? exist.getNodeType() : dept.getNodeType();
        if (!nodeType.equals(exist.getNodeType())) {
            throw new IllegalArgumentException("节点类型不允许变更");
        }
        applyOrgLevel(nodeType, dept.getOrgLevel());
        dept.setId(id);
        dept.setNodeType(nodeType);
        if (!"COMPANY".equals(nodeType)) {
            dept.setOrgLevel(null);
        }
        // 若切换了父部门，更新 ancestors 及子孙
        if (dept.getParentId() != null && !dept.getParentId().equals(exist.getParentId())) {
            validateParent(dept.getParentId(), nodeType);
            String newAncestors = buildAncestors(dept.getParentId());
            String oldAncestors = exist.getAncestors() == null ? "" : exist.getAncestors();
            dept.setAncestors(newAncestors);
            updateChildrenAncestors(id, oldAncestors, newAncestors);
        }
        updateById(dept);
    }

    /**
     * 校验父节点合法性：
     * 公司节点 → 父级只能是根(0)或其他公司节点；
     * 部门节点 → 父级必须是公司或部门节点（不允许挂根）。
     */
    private void validateParent(Long parentId, String nodeType) {
        if (parentId == null || parentId == 0L) {
            if ("DEPARTMENT".equals(nodeType)) {
                throw new IllegalArgumentException("部门必须挂在公司或部门下");
            }
            return;
        }
        SysDept parent = getById(parentId);
        if (parent == null) {
            throw new IllegalArgumentException("上级节点不存在");
        }
        if ("COMPANY".equals(nodeType) && !"COMPANY".equals(parent.getNodeType())) {
            throw new IllegalArgumentException("公司只能挂在公司下，不能挂在部门下");
        }
    }

    /** 公司身份标签枚举校验（部门节点标签强制为 null） */
    private void applyOrgLevel(String nodeType, String orgLevel) {
        if (!"COMPANY".equals(nodeType)) {
            return;
        }
        if (orgLevel != null && !orgLevel.isEmpty() && !ORG_LEVELS.contains(orgLevel)) {
            throw new IllegalArgumentException("公司身份标签非法");
        }
    }

    /** 为公司节点自动创建「公司本级」部门（dept_code = 公司code + '_self'），幂等 */
    private void createSelfDept(SysDept company) {
        if (company.getDeptCode() == null || company.getDeptCode().isEmpty()) {
            return;
        }
        String selfCode = company.getDeptCode() + "_self";
        LambdaQueryWrapper<SysDept> query = new LambdaQueryWrapper<>();
        query.eq(SysDept::getDeptCode, selfCode);
        if (count(query) > 0) {
            return;
        }
        SysDept self = new SysDept();
        self.setParentId(company.getId());
        self.setAncestors((company.getAncestors() == null ? "0" : company.getAncestors())
                + "," + company.getId());
        self.setDeptName(company.getDeptName() + "本级");
        self.setDeptCode(selfCode);
        self.setNodeType("DEPARTMENT");
        self.setOrgLevel(null);
        self.setSortOrder(0);
        self.setStatus(1);
        save(self);
    }

    private void updateChildrenAncestors(Long deptId, String oldAncestors, String newAncestors) {
        LambdaQueryWrapper<SysDept> query = new LambdaQueryWrapper<>();
        query.likeRight(SysDept::getAncestors, oldAncestors + "," + deptId);
        List<SysDept> children = list(query);
        for (SysDept child : children) {
            String ca = child.getAncestors() == null ? "" : child.getAncestors();
            String updated = newAncestors + "," + deptId + ca.substring((oldAncestors + "," + deptId).length());
            child.setAncestors(updated);
        }
        updateBatchById(children);
    }

    private String buildAncestors(Long parentId) {
        if (parentId == null || parentId == 0L) {
            return "0";
        }
        SysDept parent = getById(parentId);
        if (parent == null) {
            return "0";
        }
        String parentAncestors = parent.getAncestors() == null ? "0" : parent.getAncestors();
        return parentAncestors + "," + parentId;
    }

    @Override
    @Transactional
    public void updateStatus(Long id, Integer status) {
        SysDept dept = new SysDept();
        dept.setId(id);
        dept.setStatus(status);
        updateById(dept);
    }

    @Override
    @Transactional
    public void removeWithCheck(Long id) {
        // 检查是否有子部门
        LambdaQueryWrapper<SysDept> childQuery = new LambdaQueryWrapper<>();
        childQuery.eq(SysDept::getParentId, id);
        long childCount = count(childQuery);
        if (childCount > 0) {
            throw new IllegalStateException("存在子部门，不允许删除");
        }
        // 检查是否有用户
        LambdaQueryWrapper<SysUser> userQuery = new LambdaQueryWrapper<>();
        userQuery.eq(SysUser::getDeptId, id);
        long userCount = sysUserMapper.selectCount(userQuery);
        if (userCount > 0) {
            throw new IllegalStateException("部门下存在用户，不允许删除");
        }
        removeById(id);
    }
}
