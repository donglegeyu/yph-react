package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@TableName("sys_dept")
public class SysDept {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long parentId;

    private String ancestors;

    private String deptName;

    private String deptCode;

    /** 节点类型：COMPANY 公司 / DEPARTMENT 部门 */
    private String nodeType;

    /** 公司身份标签：GROUP 总公司 / PRO 专业公司 / PROVINCE 省公司 / SUB 分子公司；部门节点为 null */
    private String orgLevel;

    private Integer sortOrder;

    private Long leaderUserId;

    private Integer status;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;

    @TableField(exist = false)
    private List<SysDept> children;

    @TableField(exist = false)
    private Long userCount;
}
