package com.material.server.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.IService;
import com.material.server.dto.SysUserVO;
import com.material.server.entity.SysDomain;
import com.material.server.entity.SysUser;

import java.util.List;

public interface SysUserService extends IService<SysUser> {

    IPage<SysUserVO> page(Page<SysUser> page, String username, Integer status, Long deptId);

    SysUserVO getDetailById(Long id);

    SysUser create(SysUser user, List<Long> roleIds);

    void update(Long id, SysUser user, List<Long> roleIds);

    void updateStatus(Long id, Integer status);

    /**
     * 重置密码为随机 8 位（含大小写字母+数字，去除易混淆字符）。
     * 返回明文新密码，供管理员一次性告知用户；库内仅存 BCrypt 哈希。
     */
    String resetPassword(Long id);

    /**
     * 差量分配域门禁卡：只增删变动项，未变动有效行保留 granted_at/expire_at。
     * expireDays 为 null 时新增行为永久授权，否则为临时授权（1-30 天，到期自动回收）。
     */
    void assignDomains(Long userId, Long[] domainIds, Integer expireDays);

    List<SysDomain> getUserDomains(Long userId);
}
