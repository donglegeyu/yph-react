package com.material.server.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.material.server.entity.SysGrant;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 授权主体泛化 Mapper。
 *
 * 物理删除方法说明：sys_grant 有唯一键 uk_grant_principal_role (principal_type, principal_id, role_id)，
 * 逻辑删除（deleted=1）的行仍占用唯一键，会导致「删除后重新挂同一角色」报 1062 冲突。
 * 因此删除走物理删；新增前也物理清理同键历史行（含已逻辑删除的），保证唯一键永不冲突。
 */
@Mapper
public interface SysGrantMapper extends BaseMapper<SysGrant> {

    /** 按业务唯一键物理删除（含逻辑删除行），用于删除与重挂前清理 */
    @Delete("DELETE FROM sys_grant WHERE principal_type = #{principalType} " +
            "AND principal_id = #{principalId} AND role_id = #{roleId}")
    int physicalDeleteByKey(@Param("principalType") String principalType,
                            @Param("principalId") Long principalId,
                            @Param("roleId") Long roleId);

    /** 按主键物理删除 */
    @Delete("DELETE FROM sys_grant WHERE id = #{id}")
    int physicalDeleteById(@Param("id") Long id);
}
