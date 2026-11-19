package com.material.server.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 数据权限例外规则（P2，V46 建表）。
 *
 * 在 MAIN 层（data_scope）基础上叠加：
 * - effect=ALLOW：放宽可见范围（final OR 规则条件）
 * - effect=DENY：收紧可见范围（final AND NOT 规则条件）
 * conditions 为 JSON 字符串，支持键：domain_id_in（数组）、dept_id_in（数组）、create_by_eq（数值）。
 */
@Data
@TableName("sys_data_rule")
public class SysDataRule {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 生效角色（sys_role.id） */
    private Long roleId;

    /** 限定域（null = 全部域） */
    private Long domainId;

    /** 规则层级：HIGH（高水位）/ LOW（低水位），预演与配置展示用 */
    private String tier;

    /** 适用操作：ALL / list / view 等（当前行级注入按 ALL 处理） */
    private String action;

    /** 效果：ALLOW / DENY */
    private String effect;

    /** 目标类型：ALL / TABLE */
    private String objectType;

    /** 目标值：objectType=TABLE 时为物理表名 */
    private String objectValue;

    /** 行匹配条件（JSON 字符串，多键 AND） */
    private String conditions;

    /** 1 启用 / 0 停用 */
    private Integer enabled;

    private String remark;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    @TableLogic
    private Integer deleted;
}
