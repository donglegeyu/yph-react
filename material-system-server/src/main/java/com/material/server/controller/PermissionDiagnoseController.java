package com.material.server.controller;

import com.material.server.annotation.RequirePerm;
import com.material.server.dto.PermissionDiagnoseVO;
import com.material.server.service.PermissionDiagnoseService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * 配置诊断器「为什么看不到」（V2.1 §4.6）。
 * 双轨菜单授权（域陈列 ∩ 角色额度）的最大运维痛点是"配了没生效"，
 * 本接口把决策链路（门禁卡/货架/额度/交集/双向差异）一次性吐给前端诊断页。
 */
@RestController
@RequestMapping("/api/sys/permission-diagnose")
@RequiredArgsConstructor
public class PermissionDiagnoseController {

    private final PermissionDiagnoseService permissionDiagnoseService;

    @GetMapping
    @RequirePerm("page:permission-query") // 诊断器挂在权限查询页（可查任意用户决策链路，收敛到权限查询权限）
    public Map<String, Object> diagnose(@RequestParam Long userId, @RequestParam Long domainId) {
        PermissionDiagnoseVO data = permissionDiagnoseService.diagnose(userId, domainId);
        Map<String, Object> response = new HashMap<>();
        response.put("code", 200);
        response.put("data", data);
        return response;
    }
}
