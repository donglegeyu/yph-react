package com.material.server.service;

import java.util.Set;

/**
 * 权限点实时解析服务（V2.1 §10：token 只放身份，权限实时查）。
 *
 * 解析口径：额度轨推导（角色勾了菜单额度 ⇒ 该菜单下全部 PAGE/API 权限点）
 * ∪ 显式授权（sys_role_permission），取并集；PLATFORM 平台超管直通 "*"。
 */
public interface PermissionService {

    /**
     * 实时解析用户权限码集合（60s 内存缓存，角色/授权变更最迟 60s 生效）。
     * PLATFORM 用户返回含 "*" 的集合。
     */
    Set<String> resolvePerms(Long userId);

    /** 单点校验：PLATFORM 或权限集合含 "*" / 精确 code 时通过 */
    boolean hasPerm(Long userId, String code);

    /** 使指定用户权限缓存失效（角色/授权变更后调用） */
    void evict(Long userId);

    /** 清空全部权限缓存 */
    void evictAll();
}
