package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.material.server.annotation.RequirePerm;
import com.material.server.common.BusinessException;
import com.material.server.common.PageResult;
import com.material.server.common.Result;
import com.material.server.dto.PageDefinitionDTO;
import com.material.server.dto.PublishResultDTO;
import com.material.server.dto.ReadyCheckDTO;
import com.material.server.entity.PageDefinition;
import com.material.server.service.PageDefinitionService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/page-definitions")
@RequiredArgsConstructor
public class PageDefinitionController {

    private final PageDefinitionService pageDefinitionService;

    /**
     * 列表（分页）
     */
    @GetMapping
    @RequirePerm("page:page-generator") // 页面定义属开发工具（V2.1 §11）
    public Result<PageResult<PageDefinition>> list(
            @RequestParam(defaultValue = "1") Integer pageNum,
            @RequestParam(defaultValue = "20") Integer pageSize,
            @RequestParam(required = false) String pageKey,
            @RequestParam(required = false) String pageName,
            @RequestParam(required = false) String status) {

        Page<PageDefinition> page = new Page<>(pageNum, pageSize);
        LambdaQueryWrapper<PageDefinition> query = new LambdaQueryWrapper<>();

        if (pageKey != null && !pageKey.isEmpty()) {
            query.like(PageDefinition::getPageKey, pageKey);
        }
        if (pageName != null && !pageName.isEmpty()) {
            query.like(PageDefinition::getPageName, pageName);
        }
        if (status != null && !status.isEmpty()) {
            query.eq(PageDefinition::getStatus, status);
        }
        query.orderByDesc(PageDefinition::getUpdatedTime);

        Page<PageDefinition> result = pageDefinitionService.page(page, query);
        long total = pageDefinitionService.count(query);

        PageResult<PageDefinition> pageResult = PageResult.of(
                result.getRecords(), total, result.getCurrent(), result.getSize());
        return Result.success(pageResult);
    }

    /**
     * 获取 schema（反序列化 JSON）
     */
    @GetMapping("/{id}/schema")
    @RequirePerm("page:page-generator")
    public Result<PageDefinitionDTO> getSchema(@PathVariable Long id) {
        return Result.success(pageDefinitionService.getSchema(id));
    }

    /**
     * 获取详情（返回 entity 本身，不含 schema 反序列化）
     */
    @GetMapping("/{id}")
    @RequirePerm("page:page-generator")
    public Result<PageDefinition> detail(@PathVariable Long id) {
        return Result.success(pageDefinitionService.getById(id));
    }

    /**
     * 保存草稿（创建或更新）
     */
    @PostMapping("/save")
    @RequirePerm("api:page-generator:update") // 保存草稿含编辑语义
    public Result<Long> save(@RequestBody PageDefinitionDTO dto,
                             @RequestHeader(value = "X-User-Name", required = false) String operator) {
        Long id = pageDefinitionService.saveSchema(dto, operator != null ? operator : "system");
        return Result.success(id);
    }

    /**
     * 发布（联动生成建表迁移脚本，只生成不执行；无脚本时返回表就绪状态）
     *
     * @param id       页面定义 ID
     * @param domainId 当前域 ID（菜单仅同步到该域，不跨域开放）
     */
    @PostMapping("/{id}/publish")
    @RequirePerm("api:page-generator:update")
    public Result<PublishResultDTO> publish(@PathVariable Long id,
                                            @RequestParam(required = false) Long domainId,
                                            @RequestHeader(value = "X-User-Name", required = false) String operator) {
        PublishResultDTO result = pageDefinitionService.publish(id, domainId, operator != null ? operator : "system");
        return Result.success(result);
    }

    /**
     * 就绪检查：校验目标数据表与配置列是否真实存在，并更新页面的迁移状态
     */
    @PostMapping("/{id}/check-migration-ready")
    @RequirePerm("api:page-generator:update")
    public Result<ReadyCheckDTO> checkMigrationReady(@PathVariable Long id) {
        return Result.success(pageDefinitionService.checkMigrationReady(id));
    }

    /**
     * 取消发布：状态改回 draft，并反向清理菜单联动
     */
    @PostMapping("/{id}/unpublish")
    @RequirePerm("api:page-generator:update")
    public Result<Void> unpublish(@PathVariable Long id,
                                  @RequestHeader(value = "X-User-Name", required = false) String operator) {
        pageDefinitionService.unpublish(id, operator != null ? operator : "system");
        return Result.success();
    }

    /**
     * 删除
     */
    @DeleteMapping("/{id}")
    @RequirePerm("api:page-generator:delete")
    public Result<Void> delete(@PathVariable Long id) {
        pageDefinitionService.removeById(id);
        return Result.success();
    }
}
