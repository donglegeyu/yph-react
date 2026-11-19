#!/usr/bin/env bash
# 开发环境体检：启动开发前跑一次，红绿灯输出关键服务状态
# 用法: bash scripts/check-dev-env.sh
# 只读检查，不修改任何状态。Last updated: 2026-11-19

GREEN=$'\033[32m✓\033[0m'
RED=$'\033[31m✗\033[0m'
WARN=$'\033[33m⚠\033[0m'
NOK=0

ok()   { echo "  $GREEN  $1"; }
bad()  { echo "  $RED  $1"; NOK=$((NOK+1)); }
tip()  { echo "        $WARN $1"; }

echo "== 逸品汇开发环境体检 $(date '+%H:%M:%S') =="

# --- 前端 Vite (3001) ---
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://localhost:3001 2>/dev/null)
if [ "$code" != "000" ] && [ -n "$code" ]; then
  ok "前端 Vite (3001)            HTTP $code"
else
  bad "前端 Vite (3001)            未响应"
  tip "cd react-system && npx vite --host 0.0.0.0 --port 3001"
fi

# --- 主后端 (8081) ---
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://localhost:8081/api/nav-menus 2>/dev/null)
if [ "$code" != "000" ] && [ -n "$code" ]; then
  ok "主后端 (8081)               HTTP $code"
else
  bad "主后端 (8081)               未响应"
  tip "cd material-system-server && ./restart-safe.sh"
fi

# --- 审批服务 (8082) ---
body=$(curl -s --max-time 3 http://localhost:8082/api/approval/health 2>/dev/null)
if echo "$body" | grep -q '"status":"UP"'; then
  ok "审批服务 (8082)             $body"
else
  bad "审批服务 (8082)             未响应"
  tip "cd approval-server && java -jar target/approval-server-0.1.0-SNAPSHOT.jar"
  tip "若无 jar 先构建: cd approval-server && mvn -DskipTests package"
fi

# --- MySQL 容器（双容器事故防护） ---
mysql_cnt=$(docker ps --format '{{.Names}}' 2>/dev/null | grep -c '^material-mysql-react$')
if [ "$mysql_cnt" = "1" ]; then
  ok "MySQL 容器                  material-mysql-react"
elif [ "$mysql_cnt" = "0" ]; then
  bad "MySQL 容器                  未运行"
  tip "禁止全量 docker compose up！仅启动 mysql，先看 docs/部署运行/OPS-MANUAL.md"
else
  bad "MySQL 容器                  发现 $mysql_cnt 个（双容器事故！）"
  tip "立即检查: docker ps | grep mysql，勿再执行全量 compose up"
fi

# --- 后端容器 ---
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^material-backend-react$'; then
  ok "后端容器                    material-backend-react"
else
  bad "后端容器                    未运行"
  tip "cd material-system-server && ./restart-safe.sh"
fi

# --- 后端连接的数据库容器核对 ---
url=$(docker exec material-backend-react env 2>/dev/null | grep SPRING_DATASOURCE_URL | head -1)
if echo "$url" | grep -q '3306'; then
  ok "后端数据源                  指向容器内 3306（docker 网络）"
else
  bad "后端数据源                  未核对到: ${url:-无}"
fi

echo "== 结果: $([ $NOK -eq 0 ] && echo '全部通过' || echo "$NOK 项异常，见上方提示") =="
exit $NOK
