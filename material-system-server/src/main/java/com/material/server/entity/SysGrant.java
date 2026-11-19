package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 授权主体泛化（方案 V2.1 §4.3，从 P3 提前到 P2）。
 *
 * 部门挂角色一条搞定且随组织调整自动继承；过渡期 sys_user_role 继续生效（用户直挂走旧表），
 * sys_grant 只挂 DEPT/GROUP；principal_type=USER 预留（P3 用户组落地前不使用）。
 */
@Data
@TableName("sys_grant")
public class SysGrant {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 主体类型：DEPT 部门 / GROUP 用户组(P3 预留) / USER 预留不用 */
    private String principalType;

    /** 主体ID（部门ID/组ID） */
    private Long principalId;

    private Long roleId;

    /** 是否生效：0 否 / 1 是 */
    private Integer enabled;

    private String remark;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;
}
