package com.material.server.mapper;

import com.material.server.entity.SysDept;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Map;

@Mapper
public interface SysDeptMapper extends BaseMapper<SysDept> {

    /**
     * role-in-org：批量查部门挂角色 code（sys_grant DEPT 授权，join 启用角色）。
     * 返回 {deptId, roleCode}，调用方按 deptId 分组组装进部门链快照。
     */
    @Select("<script>"
            + "SELECT g.principal_id AS deptId, r.role_code AS roleCode "
            + "FROM sys_grant g "
            + "JOIN sys_role r ON r.id = g.role_id AND r.deleted = 0 AND r.status = 1 "
            + "WHERE g.principal_type = 'DEPT' AND g.enabled = 1 AND g.deleted = 0 "
            + "AND g.principal_id IN "
            + "<foreach collection='deptIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>"
            + "</script>")
    List<Map<String, Object>> selectDeptRoleCodes(@Param("deptIds") Collection<Long> deptIds);

    /**
     * role-in-org：批量查部门成员及各自全局角色 code（sys_user + sys_user_role）。
     * 返回 {deptId, userId, roleCode}；无角色成员 roleCode 为 null，调用方保留成员（空角色集）。
     */
    @Select("<script>"
            + "SELECT u.dept_id AS deptId, u.id AS userId, r.role_code AS roleCode "
            + "FROM sys_user u "
            + "LEFT JOIN sys_user_role ur ON ur.user_id = u.id "
            + "LEFT JOIN sys_role r ON r.id = ur.role_id AND r.deleted = 0 AND r.status = 1 "
            + "WHERE u.deleted = 0 AND u.status = 1 "
            + "AND u.dept_id IN "
            + "<foreach collection='deptIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>"
            + "</script>")
    List<Map<String, Object>> selectDeptMemberRoles(@Param("deptIds") Collection<Long> deptIds);
}
