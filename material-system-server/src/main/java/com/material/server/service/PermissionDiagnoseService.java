package com.material.server.service;

import com.material.server.dto.PermissionDiagnoseVO;

/**
 * 配置诊断器（V2.1 §4.6）：输入用户 + 域，输出菜单可见性的完整决策链路与双向差异。
 * 复用现有三张表（sys_user_domain / sys_domain_menu / sys_role_menu）纯差集计算，无新表。
 */
public interface PermissionDiagnoseService {

    PermissionDiagnoseVO diagnose(Long userId, Long domainId);
}
