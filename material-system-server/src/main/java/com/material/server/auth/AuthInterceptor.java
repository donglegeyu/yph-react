package com.material.server.auth;

import com.auth0.jwt.exceptions.JWTVerificationException;
import com.material.server.annotation.RequirePerm;
import com.material.server.service.PermissionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;
import java.util.List;

/**
 * 登录态与权限码拦截器。
 *
 * V2.1 收紧模式（§10）：白名单外全量强制登录（无 token 401）；标注 @RequirePerm 的接口
 * 额外做权限码实时校验（PermissionService，60s 缓存），不再依赖 token 内冻结的 perms。
 * GET /api/nav-menus 已移出白名单（需登录，防菜单枚举）。
 * 前提：前端已全局包装 fetch，/api 同源请求自动携带 Authorization（main.tsx）。
 */
@Component
@RequiredArgsConstructor
public class AuthInterceptor implements HandlerInterceptor {

    private static final AntPathMatcher MATCHER = new AntPathMatcher();

    private static final List<String> WHITELIST = List.of(
            "/api/auth/login",
            "/api/internal/**",
            "/uploads/**",
            "/error",
            "/v3/api-docs/**",
            "/swagger-ui/**"
    );

    private final JwtUtils jwtUtils;
    private final PermissionService permissionService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        if (!(handler instanceof HandlerMethod handlerMethod)) {
            return true;
        }

        String path = request.getRequestURI();
        if (isWhitelisted(path)) {
            return true;
        }

        RequirePerm requirePerm = handlerMethod.getMethodAnnotation(RequirePerm.class);
        if (requirePerm == null) {
            requirePerm = handlerMethod.getBeanType().getAnnotation(RequirePerm.class);
        }

        String authorization = request.getHeader("Authorization");
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            writeError(response, 401, "未登录或登录已过期");
            return false;
        }

        UserContext.JwtUser user;
        try {
            user = jwtUtils.verify(authorization.substring(7).trim());
        } catch (JWTVerificationException | IllegalArgumentException ex) {
            writeError(response, 401, "登录状态无效，请重新登录");
            return false;
        }
        // 当前域上下文（P2 数据权限域边界）：前端统一携带 X-Domain-Id 请求头
        user = user.withDomainId(parseDomainId(request.getHeader("X-Domain-Id")));
        UserContext.set(user);

        if (requirePerm != null) {
            String code = requirePerm.value();
            // 权限码实时校验（PLATFORM 直通；60s 缓存）
            boolean pass = permissionService.hasPerm(user.userId(), code)
                    // 兜底：旧 token 内已冻结的 perms 仍可用（兼容 8h 内未重新登录的会话）
                    || user.hasPerm(code);
            if (!pass) {
                writeError(response, 403, "无权限执行该操作");
                return false;
            }
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        UserContext.clear();
    }

    private boolean isWhitelisted(String path) {
        return WHITELIST.stream().anyMatch(pattern -> MATCHER.match(pattern, path));
    }

    /** 解析 X-Domain-Id 请求头（非法值忽略，返回 null 表示无域上下文） */
    private Long parseDomainId(String headerValue) {
        if (headerValue == null || headerValue.isBlank()) {
            return null;
        }
        try {
            return Long.valueOf(headerValue.trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private void writeError(HttpServletResponse response, int code, String message) throws IOException {
        response.setStatus(code);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(
                "{\"code\":" + code + ",\"message\":\"" + message + "\",\"data\":null}");
    }
}
