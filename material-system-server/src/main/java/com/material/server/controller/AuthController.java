package com.material.server.controller;

import com.material.server.common.Result;
import com.material.server.dto.LoginResult;
import com.material.server.service.AuditService;
import com.material.server.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final AuditService auditService;

    @PostMapping("/login")
    public Result<LoginResult> login(@RequestBody Map<String, String> body, HttpServletRequest request) {
        String username = body.get("username");
        String password = body.get("password");
        String ip = request.getRemoteAddr();
        try {
            LoginResult result = authService.login(username, password, ip);
            auditService.logLogin(result.getId(), username, true, ip, "登录成功");
            return Result.success("登录成功", result);
        } catch (Exception e) {
            auditService.logLogin(null, username, false, ip, "登录失败：" + e.getMessage());
            throw e;
        }
    }
}
