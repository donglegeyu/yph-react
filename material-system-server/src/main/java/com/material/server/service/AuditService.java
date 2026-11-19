package com.material.server.service;

/**
 * 审计日志服务（V2.1 §8.2）。
 * V1 落两类：登录日志 + 授权变更日志（域陈列配置变更纳入授权变更日志）。
 * 写入失败不影响主流程（内部吞异常并 warn）。
 */
public interface AuditService {

    /**
     * 登录日志（成功/失败均记录）。
     *
     * @param operatorId   用户ID（用户不存在时为 null）
     * @param operatorName 登录账号
     * @param success      是否成功
     * @param ip           来源 IP
     * @param detail       失败原因等说明
     */
    void logLogin(Long operatorId, String operatorName, boolean success, String ip, String detail);

    /**
     * 授权变更 / 域陈列变更 / 敏感操作日志（操作人从 UserContext 取）。
     *
     * @param category AUTHZ_CHANGE / DOMAIN_CONFIG / SENSITIVE_OP
     * @param domainId 关联域ID（可为 null）
     * @param target   操作对象标识，如 user:zhangsan、role:admin、domain:sc:menus
     * @param detail   变更详情（Map/List 会序列化为 JSON）
     */
    void logAuthzChange(String category, Long domainId, String target, Object detail);
}
