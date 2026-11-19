package com.material.server.auth;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.entity.SysUser;
import com.material.server.mapper.SysUserMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 启动时一次性迁移：把 sys_user 中的存量明文密码 BCrypt 哈希化。
 *
 * 背景（权限体系现状 #2）：历史密码以明文存储与比对，重置密码固定 123123。
 * BCrypt.matches 无法命中明文，故必须保证部署新版本后先全量哈希，否则存量用户无法登录。
 * 判定标准：不以 $2 开头的 password 视为明文。中台用户量小，秒级完成。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PasswordMigrator implements ApplicationRunner {

    private final SysUserMapper sysUserMapper;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(ApplicationArguments args) {
        // 全量查询后内存过滤（中台用户量小），$2 开头视为已是 BCrypt 哈希
        List<SysUser> users = sysUserMapper.selectList(new LambdaQueryWrapper<>());
        int migrated = 0;
        for (SysUser user : users) {
            String password = user.getPassword();
            if (password == null || password.isEmpty() || password.startsWith("$2")) {
                continue;
            }
            SysUser update = new SysUser();
            update.setId(user.getId());
            update.setPassword(passwordEncoder.encode(password));
            sysUserMapper.updateById(update);
            migrated++;
        }
        if (migrated > 0) {
            log.info("存量明文密码已 BCrypt 哈希化：{} 个账号", migrated);
        }
    }
}
