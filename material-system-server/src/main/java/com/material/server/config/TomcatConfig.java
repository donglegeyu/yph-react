package com.material.server.config;

import org.springframework.boot.web.embedded.tomcat.TomcatConnectorCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Tomcat 请求头上限调优。
 *
 * 背景：Tomcat 默认 maxHttpHeaderSize=8192（8KB）。登录态 token（JWT）的 perms 声明
 * 会随角色授权的权限码数量膨胀（实测 dev_leader 达 7971 字节），叠加浏览器常规请求头
 * （Cookie/Accept/Referer 等）后超限，Tomcat 在进入 Spring 之前直接返回 400 错误页
 * （非 JSON、无业务日志，表现为「偶发提交失败」）。调大到 32KB 一并覆盖后续权限码增长。
 *
 * 注意：不要改 application.yml（运维只读文件），用本扩展点代码化配置等效生效。
 */
@Configuration
public class TomcatConfig {

    @Bean
    public TomcatConnectorCustomizer maxHttpHeaderSizeCustomizer() {
        return connector -> connector.setProperty("maxHttpHeaderSize", "32768");
    }
}
