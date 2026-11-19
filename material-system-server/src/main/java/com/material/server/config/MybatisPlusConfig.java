package com.material.server.config;

import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.DataPermissionInterceptor;
import com.material.server.auth.DataRowPermissionHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * MyBatis-Plus 插件配置（P2 数据权限）。
 *
 * DataPermissionInterceptor：SELECT 行条件注入（MultiDataPermissionHandler 按表回调白名单）。
 * 分页插件（PaginationInnerInterceptor）本轮不引入：当前列表页为全量返回 + 前端展示分页，
 * 引入后 records 行为变化，留待后续单独评估（P2 计划评审留置项）。
 */
@Configuration
@RequiredArgsConstructor
public class MybatisPlusConfig {

    private final DataRowPermissionHandler dataRowPermissionHandler;

    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor() {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        // 行条件注入（P2 数据权限：白名单表 domain_id/dept_id/create_by + 域边界）
        interceptor.addInnerInterceptor(new DataPermissionInterceptor(dataRowPermissionHandler));
        return interceptor;
    }
}
