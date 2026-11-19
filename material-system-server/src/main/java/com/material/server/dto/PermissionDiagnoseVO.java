package com.material.server.dto;

import lombok.Data;

import java.util.List;

/**
 * 配置诊断器 VO（V2.1 §4.6「为什么看不到」）。
 * 输入 userId + domainId，输出：门禁卡 / 域陈列（货架）/ 角色额度 / 交集 / 双向差异。
 */
@Data
public class PermissionDiagnoseVO {

    private UserInfo user;
    private DomainInfo domain;

    /** 门禁卡（sys_user_domain）：能否进入该域 */
    private GateCard gateCard;

    /** 平台超管短路标记：true 时可见 = 域全量，不查角色额度 */
    private boolean platform;

    /** 域陈列清单（sys_domain_menu，货架） */
    private List<MenuItem> domainMenus;

    /** 角色额度清单（sys_role_menu，按角色聚合） */
    private List<RoleQuota> roleQuotas;

    /** 实际可见（域陈列 ∩ 角色额度；PLATFORM 时 = 域全量） */
    private List<MenuItem> visibleMenus;

    /** 双向差异诊断 */
    private Diff diff;

    @Data
    public static class UserInfo {
        private Long id;
        private String username;
        private String nickname;
        private String userType;
    }

    @Data
    public static class DomainInfo {
        private Long id;
        private String name;
    }

    @Data
    public static class GateCard {
        /** 是否持有该域门禁卡 */
        private boolean held;
        private String message;
    }

    @Data
    public static class MenuItem {
        private Long menuId;
        private String key;
        /** 展示名：域定制名优先，回退 nav_menu.label */
        private String name;
        private String path;
        private Integer sort;
    }

    @Data
    public static class RoleQuota {
        private Long roleId;
        private String roleName;
        private List<MenuItem> menus;
    }

    @Data
    public static class Diff {
        /** 有货没额度：域陈列有、角色额度无 → 用户看不到 */
        private List<MenuItem> onShelfNoQuota;
        /** 有额度没货架：角色额度有、域陈列无 → 用户看不到 */
        private List<MenuItem> hasQuotaNoShelf;
        private String message;
    }
}
