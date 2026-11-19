package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.common.Result;
import com.material.server.entity.MenuView;
import com.material.server.service.MenuViewService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 用户管理页专用视图端点：复用 menu_view 表，pageType 固定为 user-management 实现页面隔离。
 * 与 CraftsmanViewController 同构（GET 列表 / POST 保存 / DELETE 删除）。
 */
@RestController
@RequestMapping("/api/sys-user-views")
@RequiredArgsConstructor
public class SysUserViewController {

    private static final String PAGE_TYPE = "user-management";

    private final MenuViewService menuViewService;

    @GetMapping
    public Result<List<MenuView>> list() {
        LambdaQueryWrapper<MenuView> query = new LambdaQueryWrapper<>();
        query.eq(MenuView::getPageType, PAGE_TYPE).orderByDesc(MenuView::getCreateTime);
        return Result.success(menuViewService.list(query));
    }

    @PostMapping
    public Result<Long> save(@RequestBody MenuView view) {
        view.setPageType(PAGE_TYPE);
        view.setUserId("default-user");
        menuViewService.save(view);
        return Result.success(view.getId());
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        menuViewService.removeById(id);
        return Result.success();
    }
}
