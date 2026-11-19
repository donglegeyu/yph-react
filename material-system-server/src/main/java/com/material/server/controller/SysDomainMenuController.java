package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.material.server.annotation.RequirePerm;
import com.material.server.common.Result;
import com.material.server.entity.SysDomainMenu;
import com.material.server.mapper.SysDomainMenuMapper;
import com.material.server.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sys/domain-menus")
@RequiredArgsConstructor
public class SysDomainMenuController {

    private final SysDomainMenuMapper sysDomainMenuMapper;
    private final AuditService auditService;

    @GetMapping
    public Result<List<SysDomainMenu>> getByDomainId(@RequestParam Long domainId) {
        LambdaQueryWrapper<SysDomainMenu> query = new LambdaQueryWrapper<>();
        query.eq(SysDomainMenu::getDomainId, domainId);
        query.orderByAsc(SysDomainMenu::getSort);
        List<SysDomainMenu> list = sysDomainMenuMapper.selectList(query);
        return Result.success(list);
    }

    @PostMapping("/batch")
    @RequirePerm("api:domain-manage:update")
    public Result<Void> saveBatch(@RequestBody List<SysDomainMenu> menus) {
        if (menus == null || menus.isEmpty()) {
            return Result.success();
        }
        Long domainId = menus.get(0).getDomainId();
        LambdaQueryWrapper<SysDomainMenu> query = new LambdaQueryWrapper<>();
        query.eq(SysDomainMenu::getDomainId, domainId);
        sysDomainMenuMapper.delete(query);

        for (SysDomainMenu menu : menus) {
            menu.setId(null);
            sysDomainMenuMapper.insert(menu);
        }
        // 域陈列变更：挂/摘菜单属于授权变更日志范围（V2.1 §8.2）
        auditService.logAuthzChange("DOMAIN_CONFIG", domainId, "domain:" + domainId + ":menus",
                java.util.Map.of("action", "saveBatch", "menuCount", menus.size()));
        return Result.success();
    }
}
