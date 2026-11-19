package com.material.server.auth;

import com.material.server.service.DataScopeService;
import com.baomidou.mybatisplus.extension.plugins.handler.MultiDataPermissionHandler;
import lombok.extern.slf4j.Slf4j;
import net.sf.jsqlparser.expression.Expression;
import net.sf.jsqlparser.schema.Table;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * MyBatis-Plus 行条件注入处理器（P2，方案 V2.1 §5.4）。
 *
 * 注入范围（白名单，D010）：首批只覆盖真实有数据的业务表；
 * 无后端表的模块（采购订单/门店对账等 mock 页面）延后，表落地时补白名单。
 *
 * 仅平台超管（PLATFORM 直通）与未登录上下文（系统调用/异步线程）跳过注入；
 * 灰度期注入异常时放行并记 error 日志（fail-open，方案平滑约束），后续切 fail-close。
 *
 * DataScopeService 用 ObjectProvider 延迟解析：拦截器在 sqlSessionFactory 创建期被收集，
 * 直接依赖 Mapper 会导致 sqlSessionTemplate 循环依赖（BeanCurrentlyInCreationException）。
 */
@Slf4j
@Component
public class DataRowPermissionHandler implements MultiDataPermissionHandler {

    /** P2 首批行条件注入白名单（小写表名） */
    private static final Set<String> INJECTED_TABLES = Set.of("material_application", "construction_application");

    private final ObjectProvider<DataScopeService> dataScopeServiceProvider;

    public DataRowPermissionHandler(ObjectProvider<DataScopeService> dataScopeServiceProvider) {
        this.dataScopeServiceProvider = dataScopeServiceProvider;
    }

    @Override
    public Expression getSqlSegment(Table table, Expression where, String mappedStatementId) {
        UserContext.JwtUser user = UserContext.get();
        if (user == null || user.isAdmin()) {
            return null;
        }
        String tableName = table.getName().replace("`", "").replace("\"", "").toLowerCase();
        if (!INJECTED_TABLES.contains(tableName)) {
            return null;
        }
        DataScopeService dataScopeService = dataScopeServiceProvider.getIfAvailable();
        if (dataScopeService == null) {
            return null;
        }
        try {
            return dataScopeService.buildRowCondition(user, tableName);
        } catch (Exception ex) {
            // 灰度期 fail-open：注入异常放行，避免阻断业务；error 日志便于观察切换 fail-close
            log.error("[数据权限] 行条件注入失败，跳过注入（fail-open）table={} statement={}",
                    tableName, mappedStatementId, ex);
            return null;
        }
    }
}
