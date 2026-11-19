# 新建 Mapper 漏 @Mapper 注解 → 启动失败重启循环

> Last updated: 2026-11-19

## 现象

mvn 编译 BUILD SUCCESS，但后端容器反复重启、健康检查超时。日志报：

```
APPLICATION FAILED TO START
No qualifying bean of type 'com.material.server.mapper.XxxMapper' available
```

## 根因

本项目**没有 `@MapperScan`**（MaterialSystemApplication 只标注 `@SpringBootApplication`），
每个 Mapper 靠接口上单独标注 `@Mapper` 注册为 Bean（如 SysUserRoleMapper）。
新建 Mapper 忘加 `@Mapper` → 编译正常但 Spring 容器无此 Bean →
注入它的 Service/Controller 创建失败 → 整个应用启动失败 → 容器重启循环。

## 正确做法

```java
@Mapper  // ← 必须标注（本项目无 @MapperScan 全局扫描）
public interface SysGrantMapper extends BaseMapper<SysGrant> {
}
```

## 排查路径

1. `docker logs material-backend-react | grep -E "APPLICATION FAILED|No qualifying bean"` 直接给出缺哪个 Bean
2. 编译成功但启动失败 = Bean 注册/依赖问题，不是语法问题

## 关联

- 事故文件：SysGrantMapper.java（批次 3，2026-11-19 两次构建失败：①Controller 缺 import 编译错 ②Mapper 漏 @Mapper 运行错）
