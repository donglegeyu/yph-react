package com.material.server;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.flyway.FlywayAutoConfiguration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 排除 FlywayAutoConfiguration：
 * Spring Boot 3.2.5 的自动配置要求 Flyway 9.x，但服务器 MySQL 5.7 只能用 7.15.0。
 * 由 FlywayConfig 类手动接管迁移逻辑。
 *
 * @MapperScan 全局扫描 mapper 包注册 MyBatis Mapper Bean，
 * 新建 Mapper 不再依赖单独标注 @Mapper（漏标会导致启动失败重启循环）。
 */
@SpringBootApplication(exclude = { FlywayAutoConfiguration.class })
@MapperScan("com.material.server.mapper")
@EnableScheduling
public class MaterialSystemApplication {
    public static void main(String[] args) {
        SpringApplication.run(MaterialSystemApplication.class, args);
    }
}
