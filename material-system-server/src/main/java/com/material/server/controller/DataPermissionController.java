package com.material.server.controller;

import com.material.server.annotation.RequirePerm;
import com.material.server.common.Result;
import com.material.server.service.DataScopeService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 数据权限预演（P2 批次 4）：按指定用户模拟行条件注入，
 * 供权限查询页「数据预演」标签展示角色解析、data_scope、例外规则与可见行数。
 */
@RestController
@RequestMapping("/api/data-permission")
@RequiredArgsConstructor
public class DataPermissionController {

    private final DataScopeService dataScopeService;

    /**
     * GET /api/data-permission/preview?userId=4&deptId=2&domainId=1&table=material_application
     */
    @GetMapping("/preview")
    @RequirePerm("page:permission-query")
    public Result<DataScopeService.DataPreview> preview(
            @RequestParam Long userId,
            @RequestParam(required = false) Long deptId,
            @RequestParam(required = false) Long domainId,
            @RequestParam String table) {
        try {
            return Result.success(dataScopeService.preview(userId, deptId, domainId, table));
        } catch (IllegalArgumentException ex) {
            return Result.error(ex.getMessage());
        }
    }
}
