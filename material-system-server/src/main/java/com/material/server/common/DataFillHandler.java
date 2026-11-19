package com.material.server.common;

import com.baomidou.mybatisplus.core.handlers.MetaObjectHandler;
import com.material.server.auth.UserContext;
import org.apache.ibatis.reflection.MetaObject;
import org.springframework.stereotype.Component;

/**
 * INSERT 自动填充数据归属列（P2，方案 §5.4 渐进启用）。
 * create_by / dept_id / domain_id 由当前登录上下文填充；
 * 存量行不回填（NULL → 行条件注入跳过该条件，D13），新数据自动归属。
 * UserContext 为空（系统调用/异步线程）时跳过填充，保留 NULL。
 */
@Component
public class DataFillHandler implements MetaObjectHandler {

    @Override
    public void insertFill(MetaObject metaObject) {
        UserContext.JwtUser user = UserContext.get();
        if (user == null) {
            return;
        }
        if (user.userId() != null) {
            this.strictInsertFill(metaObject, "createBy", Long.class, user.userId());
        }
        if (user.deptId() != null) {
            this.strictInsertFill(metaObject, "deptId", Long.class, user.deptId());
        }
        if (user.domainId() != null) {
            this.strictInsertFill(metaObject, "domainId", Long.class, user.domainId());
        }
    }

    @Override
    public void updateFill(MetaObject metaObject) {
        // 归属列仅 INSERT 时填充，更新不变更归属
    }
}
