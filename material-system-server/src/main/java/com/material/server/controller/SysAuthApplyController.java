package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.material.server.annotation.RequirePerm;
import com.material.server.auth.UserContext;
import com.material.server.auth.UserContext.JwtUser;
import com.material.server.common.PageResult;
import com.material.server.common.Result;
import com.material.server.entity.SysAuthApply;
import com.material.server.service.SysAuthApplyService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * 权限自助申请（P3「我的申请」）：员工申请域权限 → 审批 → 通过后自动授权。
 */
@RestController
@RequestMapping("/api/auth-applies")
@RequiredArgsConstructor
public class SysAuthApplyController {

    private final SysAuthApplyService sysAuthApplyService;

    /** 提交申请（applyType/targetId/reason/tempDays） */
    @PostMapping
    @RequirePerm("api:my-apply:create")
    public Result<SysAuthApply> submit(@RequestBody Map<String, Object> body) {
        JwtUser user = UserContext.get();
        String applyType = (String) body.get("applyType");
        Long targetId = body.get("targetId") == null ? null : Long.valueOf(String.valueOf(body.get("targetId")));
        String reason = (String) body.get("reason");
        Integer tempDays = body.get("tempDays") == null ? null
                : Integer.valueOf(String.valueOf(body.get("tempDays")));
        SysAuthApply entity = sysAuthApplyService.submit(user.userId(), user.username(),
                applyType, targetId, reason, tempDays);
        if ("failed".equals(entity.getStatus())) {
            // passedThrough 防提权：申请记录已落库（failed），但不授权，返回明确错误
            return Result.error(500, "审批流程未就绪（业务绑定需为必审模式），本次申请未生效");
        }
        return Result.success(entity);
    }

    /** 我的申请列表（仅本人，筛选字段与列表字段一致） */
    @GetMapping("/mine")
    @RequirePerm("page:my-apply")
    public Result<PageResult<SysAuthApply>> mine(
            @RequestParam(defaultValue = "1") Integer pageNum,
            @RequestParam(defaultValue = "20") Integer pageSize,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String targetName,
            @RequestParam(required = false) Integer tempDays,
            @RequestParam(required = false) String reason,
            @RequestParam(required = false) String createTimeFrom,
            @RequestParam(required = false) String createTimeTo,
            @RequestParam(required = false) String grantTimeFrom,
            @RequestParam(required = false) String grantTimeTo,
            @RequestParam(required = false) String rejectComment) {
        JwtUser user = UserContext.get();
        Page<SysAuthApply> page = new Page<>(pageNum, pageSize);
        LambdaQueryWrapper<SysAuthApply> query = new LambdaQueryWrapper<>();
        query.eq(SysAuthApply::getApplicantId, user.userId());
        if (status != null && !status.isEmpty()) {
            query.eq(SysAuthApply::getStatus, status);
        }
        if (targetName != null && !targetName.isEmpty()) {
            query.like(SysAuthApply::getTargetName, targetName);
        }
        // tempDays=0 表示永久（库中存 NULL），>0 为临时天数
        if (tempDays != null) {
            if (tempDays == 0) {
                query.isNull(SysAuthApply::getTempDays);
            } else {
                query.eq(SysAuthApply::getTempDays, tempDays);
            }
        }
        if (reason != null && !reason.isEmpty()) {
            query.like(SysAuthApply::getReason, reason);
        }
        if (createTimeFrom != null && !createTimeFrom.isEmpty()) {
            query.ge(SysAuthApply::getCreateTime, createTimeFrom);
        }
        if (createTimeTo != null && !createTimeTo.isEmpty()) {
            query.le(SysAuthApply::getCreateTime, createTimeTo + " 23:59:59");
        }
        if (grantTimeFrom != null && !grantTimeFrom.isEmpty()) {
            query.ge(SysAuthApply::getGrantTime, grantTimeFrom);
        }
        if (grantTimeTo != null && !grantTimeTo.isEmpty()) {
            query.le(SysAuthApply::getGrantTime, grantTimeTo + " 23:59:59");
        }
        if (rejectComment != null && !rejectComment.isEmpty()) {
            query.like(SysAuthApply::getRejectComment, rejectComment);
        }
        query.orderByDesc(SysAuthApply::getCreateTime);
        Page<SysAuthApply> result = sysAuthApplyService.page(page, query);
        long total = sysAuthApplyService.count(query);
        return Result.success(PageResult.of(result.getRecords(), total, result.getCurrent(), result.getSize()));
    }

    /** 撤销本人审批中的申请 */
    @PostMapping("/{id}/cancel")
    @RequirePerm("api:my-apply:cancel")
    public Result<Void> cancel(@PathVariable Long id) {
        JwtUser user = UserContext.get();
        sysAuthApplyService.cancel(id, user.userId());
        return Result.success();
    }
}
