# E2E 测试报告 — 工匠申请审批闭环

> Last updated: 2026-11-24
> 范围：系统中心（分配账号）→ 工匠管理（工匠申请）→ 审批中心（审批流转）→ 消息中心（消息触达）
> 环境：前端 3001 / 主后端 8081 / approval-server 8082 / MySQL 3307（material_system_react + material_approval）
> 用例文档：[E2E测试用例-工匠申请闭环.md](./E2E测试用例-工匠申请闭环.md)
> 执行方式：API 主链路（curl/python 脚本）+ 浏览器 UI 复核 + 数据库核对

---

## 一、结论总览

| 模块 | 用例数 | 通过 | 未通过 | 结论 |
|------|-------|------|--------|------|
| TC-01 系统中心-分配账号 | 9 | 9 | 0 | ✅ PASS |
| TC-02 工匠管理-工匠申请 | 8 | 8 | 0（1 项带体验问题） | ✅ PASS |
| TC-03 审批中心-审批流转 | 10 | 7 | 3（BUG-02 / BUG-04 / BUG-04 连带） | ⚠️ 主链路通过，驳回路径与权限阻断 |
| TC-04 消息中心-消息触达 | 7 | 5 | 2（BUG-05） | ⚠️ 触达机制正常，收件人错误 |
| UI 复核（4 个关键页面） | 4 | 4 | 0 | ✅ PASS |

**总体判断**：
- ✅ **正常链路完整可用**：分配账号 → 创建申请（WA 编号）→ 提交审批 → 10 节点全链通过（含会签、条件分支、部门链兜底）→ 终态 approved → 流程结束 → 已办/我发起/抄送 → 审批人收到待办消息 → 已读/未读数联动。
- ❌ **三个真实缺陷**：非 admin 无法审批（BUG-02，阻断）、驳回不终止流程（BUG-04）、申请人收不到结果通知（BUG-05）；另有 1 个接口映射遗漏（BUG-01，低）。
- 建议修复优先级：**BUG-02 > BUG-04 ≈ BUG-05 > BUG-01**。

---

## 二、执行结果明细

### TC-01 系统中心 — 用户管理（9/9 PASS）

| 编号 | 用例 | 结果 | 备注 |
|------|------|------|------|
| TC-01-01 | admin 登录 | ✅ | token + perms=["*"] |
| TC-01-02 | 新建用户 testcraftsman01（研发部，ROLE_SALES） | ✅ | id=16 |
| TC-01-03 | 用户列表查询命中 | ✅ | |
| TC-01-04 | 重复用户名拦截 | ✅ | 功能拦截，但返回 500 通用码（体验问题 P-1） |
| TC-01-05 | 新账号首次登录 | ✅ | |
| TC-01-06 | 新账号角色生效 | ✅ | roles=[ROLE_SALES] |
| TC-01-07 | 重置密码（旧失效/新可登录） | ✅ | |
| TC-01-08 | 禁用登录拒绝 / 启用恢复 | ✅ | |
| TC-01-09 | UI 复核 /user-management | ✅ | 列表首行：testcraftsman01｜测试工匠01｜研发部｜启用｜销售专员 |

### TC-02 工匠管理 — 工匠申请（8/8 PASS）

| 编号 | 用例 | 结果 | 备注 |
|------|------|------|------|
| TC-02-01 | 创建草稿（WA+日期+流水编号） | ✅ | |
| TC-02-02 | 草稿列表查询 | ✅ | |
| TC-02-03 | 编辑草稿 | ✅ | |
| TC-02-04 | 提交审批（status→pending，审批实例落库） | ✅ | 依赖流程兜底配置（见环境变更 1） |
| TC-02-05 | 重复提交拦截 | ✅ | 功能拦截，但返回 500 通用码（体验问题 P-1） |
| TC-02-06 | 审批实例核对（appr_business_link / ACT_HI_PROCINST） | ✅ | |
| TC-02-07 | UI 复核 /craftsman-application | ✅ | 17 条数据，状态词表：审批中/审批通过/草稿 |
| — | 新账号创建权限 | ⚠️ 配置项 | testcraftsman01（ROLE_SALES）无 `api:craftsman-application:create` → 403，属权限配置而非代码缺陷 |

### TC-03 审批中心 — 审批流转（7/10 PASS）

| 编号 | 用例 | 结果 | 备注 |
|------|------|------|------|
| TC-03-01 | 待办出现 | ⚠️ | 仅 admin（perms="*"）可查；非 admin 全部 403 → **BUG-02** |
| TC-03-02 | 待办消息触达 | ✅ | 审批人收到 approval_todo（见 TC-04-01） |
| TC-03-03 | 逐节点通过 | ✅ | 10 节点链全部流转无卡死 |
| TC-03-04 | 会签节点（④技能评定） | ✅ | 一人通过不流转，两人齐通过才前进 |
| TC-03-05 | 条件分支（⑥保证金） | ✅ | 走默认分支 |
| TC-03-06 | 全链通过终态 | ✅ | status=approved，ACT 流程实例结束 |
| TC-03-07 | 驳回场景 | ❌ | **BUG-04**：reject 接口成功、意见落库，但流程继续前进，status 停留 pending |
| TC-03-08 | 驳回后重提 | ❌ | 被 BUG-04 连带阻断（单据非 rejected 态，pending 编辑/重提被 500 拦截） |
| TC-03-09 | 已办 / 我发起 / 抄送 | ✅ | 注意已办列表正确路径为 `/api/approval/instances/done`（`/tasks/done` 会误匹配 `/{taskId}`） |
| TC-03-10 | UI 复核 /approval/todo | ✅ | 待办页渲染正常，admin 见 3 条待办；顶部统计"提交失败 7"与测试期兜底解析失败记录一致 |

> 附注：审批通过主链路共 18 项场景断言全部通过。BUG-03（候选人未写入）已撤销——系误查 `ACT_RU_IDENTITY_LINK`（实际表名 `ACT_RU_IDENTITYLINK`），候选人 8、9 写入正常。

### TC-04 消息中心 — 消息触达（5/7 PASS）

| 编号 | 用例 | 结果 | 备注 |
|------|------|------|------|
| TC-04-01 | 审批人收到待办消息 | ✅ | notify_message id=19~25，候选人 user_id 8/9/14/15 均触达，占位符正确渲染 |
| TC-04-02 | 申请人收到结果消息 | ❌ | **BUG-05**：消息发给申请单 ID 而非真实用户 |
| TC-04-03 | 申请人消息落库正确性 | ❌ | 同 BUG-05：id=21 user_id=37（=申请单 ID，sys_user 无此用户），申请人永远收不到 |
| TC-04-04 | 未读数与列表一致 | ✅ | |
| TC-04-05 | 单条已读 | ✅ | 未读数减 1 |
| TC-04-06 | 全部已读 | ✅ | 未读数归零 |
| TC-04-07 | UI 复核 /message-center | ✅ | 列表/Tab/筛选/全部已读按钮渲染正常，6 条消息无崩溃 |

---

## 三、缺陷清单

### BUG-01（低）工匠申请详情接口漏返 approvalInstanceId

- **现象**：`GET /api/craftsman-applications/{id}` 返回体中 `approvalInstanceId=None`，但数据库 `appr_business_link` 已正确存储实例 ID（7140555a-...）。
- **影响**：前端详情页无法关联跳转审批实例详情/流程图。
- **根因**：[CraftsmanApplicationController.java](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/controller/CraftsmanApplicationController.java) 的 `toVO` 未映射该字段。
- **修复建议**：toVO 补一行 `approvalInstanceId` 映射即可（库里有数，纯展示层遗漏）。

### BUG-02（阻断）审批权限点未入库，非 admin 全部 403

- **现象**：sys_permission 表中不存在 `approval:todo:view` / `approval:approve` / `approval:reject` 等权限点，无角色持有 → 除 admin（`hasPerm("*")` 特判放行）外，任何账号的待办查询/审批/已办操作全部 403「无权限执行该操作」。
- **影响**：真实审批人（dev_leader、hr、legal、vp、ceo 等）完全无法参与审批，审批流只能靠 admin 代走。
- **根因**：[AuthInterceptor.java](file:///Users/xiongdongying/ai_project/yph-react/approval-server/src/main/java/com/material/approval/auth/AuthInterceptor.java) `@RequirePerm` 校验依赖的权限点从未通过 Flyway 初始化入库。
- **修复建议**（Flyway V55，幂等写法）：
  1. 新增权限点：`approval:todo:view`、`approval:done:view`、`approval:mine:view`、`approval:cc:view`、`approval:task:approve`、`approval:task:reject`、`approval:instance:view` 等（对照 approval-server 各 Controller 的 `@RequirePerm` 注解清单）；
  2. 新建「审批人」角色并绑定上述权限点；
  3. 将现有演示审批账号（dev_leader、dev_zhang、hr、legal、vp、ceo）挂到该角色。
  全部用 `INSERT ... SELECT ... WHERE NOT EXISTS` 保证幂等。

### BUG-04（高）驳回不终止流程，单据卡在"审批中"

- **现象**：对在途申请（38 号单，WA202611240003）执行 reject 后：审批意见落库、接口返回成功，但流程未终止——推进到下一节点 n2_sales 继续等人审批，申请单 status 仍为 pending，UI 列表显示"审批中"。
- **根因**：[BpmnGenerator.java](file:///Users/xiongdongying/ai_project/yph-react/approval-server/src/main/java/com/material/approval/service/BpmnGenerator.java) 编译 BPMN 时 userTask 只有"通过"出线（如 n1_leader 仅 flow2→n2_sales），没有驳回分支/网关；而 [ApprovalService.java](file:///Users/xiongdongying/ai_project/yph-react/approval-server/src/main/java/com/material/approval/service/ApprovalService.java) `completeTask(false)` 之后流程沿唯一出线继续前进。
- **活证据**：38 号单在途任务 `cbc19fb4-e814-11f1-...`（n2_sales，候选人 8、9），notify_message id=24/25 即该任务派发的待办。
- **修复建议**（二选一）：
  - A（流程层）：BpmnGenerator 为每个 userTask 编译驳回边界事件或排他网关，`approved=false` 时流向终止节点；
  - B（服务层，改动更小）：ApprovalService 驳回路径不走 completeTask，改用 `runtimeService` 直接删除/终止流程实例，再走既有的终态回调（与 `targetNodeKey=__start__` 终止路径逻辑对齐）。
  修复后需同步清理 38 号单等遗留的在途实例。

### BUG-05（高）审批结果消息发给"申请单 ID"，申请人永远收不到

- **现象**：notify_message id=21：`approval_result` 消息 user_id=37 —— 37 是申请单主键，sys_user 表无此用户，真实申请人收不到"审批通过/不通过"通知。
- **根因**：[CraftsmanApplicationServiceImpl.java L237](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/service/impl/CraftsmanApplicationServiceImpl.java#L235-L237)：
  ```java
  notifyMessageService.sendByTemplate("approval_result", List.of(exist.getId()), params, null);
  ```
  `exist.getId()` 是申请单 ID。submit 时（L130+）向 approval-server 传的 applicantId 也是申请单 ID，回调链路上没有真实用户 ID 可用。
- **连带排查**：[SysAuthApplyServiceImpl.java L235](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/service/impl/SysAuthApplyServiceImpl.java#L232-L235) 存在同样模式（`List.of(exist.getApplicantId())`），需确认其 applicantId 语义是否同为单据 ID。
- **修复建议**：startInstance 时传真实申请人 userId（当前登录人），回调时用它发送 approval_result；或业务回调里按 `create_by` 反查真实用户。

### 观察项 O-01（非缺陷，建议复核）占位符未替换的消息

- notify_message id=6（admin，15:46）与 id=26（user 8，22:41）内容含原样 `{taskName}`/`{businessNo}` 占位符。
- 时间点均与测试期间 `POST /api/notify-messages/send`（手动发送接口）调用吻合，而审批链路自动消息（id=19~25）占位符全部正确渲染 → 判定为测试产物而非缺陷。
- 建议复核：send 接口若允许传 template_code，是否应统一走模板渲染（当前传空 params 时占位符原样输出，易造成"消息是坏的"误解）。

### 体验问题（P）

| 编号 | 问题 | 位置 |
|------|------|------|
| P-1 | ~~重复用户名 / 重复提交 / pending 编辑均返回 500"服务器内部错误"通用码~~ ✅ 已修复（2026-11-25：GlobalExceptionHandler 增加 IllegalStateException/DuplicateKeyException 处理器，3 场景回归 400+明确文案 PASS） | [GlobalExceptionHandler.java](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/common/GlobalExceptionHandler.java) |
| P-2 | ~~ROLE_SALES 未配置 `api:craftsman-application:create` 权限~~ ✅ 已修复（随 V55 补 create/update 显式授权） | 权限初始化数据（已并入 V55） |
| P-3 | 审批待办页"提交失败"统计长期保留历史失败记录（当前 7 条），无清理/重试入口 | approval-server submit_fail_log |

---

## 四、UI 复核结果（4/4 PASS）

| 页面 | 结果 | 关键证据 |
|------|------|---------|
| /login → 登录 | ✅ | admin/admin123 登录成功，跳转 /home，JWT 落 localStorage（perms=["*"]） |
| /user-management | ✅ | 14 行数据，首行 testcraftsman01｜测试工匠01｜研发部｜启用｜销售专员，无错误边界 |
| /approval/todo | ✅ | 「待办任务」页正常渲染，3 条待办（含 2 条历史演示遗留 + WA202611200001 卡点任务），统计卡"我的待办 3 / 提交失败 7" |
| /message-center | ✅ | 收件箱/消息模板双 Tab，6 条消息，含审批待办提醒；无未读角标（数据本身已读非渲染缺陷） |
| /craftsman-application | ✅ | 17 条申请全部 WA 前缀，状态列（审批中/审批通过/草稿）渲染正确；WA202611240003 显示"审批中"佐证 BUG-04 |

---

## 五、测试环境变更清单（测试遗留）

| # | 变更 | 详情 | 回滚/处理建议 |
|---|------|------|--------------|
| 1 | 流程设计 v5 发布 | craftsmanApplication（design id=7）n1_leader/n2_sales 节点 fallback=transfer，fallbackUserIds=[8,9]（此前 submit 因部门链解析失败无法提交） | 保留：这是合理的兜底配置；待主后端 submit 传入真实部门后可评估改回 |
| 2 | 6 个演示账号密码重置 | dev_leader / dev_zhang / hr / legal / vp / ceo（密码存 /tmp/e2e_pwds.json） | 如需固定密码请另行重置 |
| 3 | 新增用户 | testcraftsman01（id=16，研发部，ROLE_SALES，状态启用） | 测试账号，可禁用或删除 |
| 4 | 测试申请单 | 37（WA202611240002 王工匠，已通过，10 节点全链）、38（WA202611240003 赵工匠，驳回后卡在 n2_sales 在途，BUG-04 现场）、另有历史 WA_HIS_* 数据 | 38 号单在途实例建议在 BUG-04 修复后清理 |
| 5 | 提交失败日志 | submit_fail_log 7 条（兜底配置前的失败尝试） | 待办页统计会持续显示，可清理 |
| 6 | 消息数据 | notify_message 新增 id=19~26 等测试消息 | 无害，可保留 |

---

## 六、遗留风险与建议下一步

1. **先修 BUG-02**（Flyway V55 权限点 + 审批人角色）——否则整个审批模块对非 admin 用户不可用，前面 3 个缺陷的复测也会被 403 卡住。
2. **BUG-04 / BUG-05 修复后回归**：驳回终止 + 驳回单重提（TC-03-07/08）+ 申请人收到结果通知（TC-04-02/03），用 38 号单清理后的新单复测。
3. **BUG-01 随手修**（toVO 一行映射），前端"查看审批进度"依赖它。
4. 部门链解析依赖 `applicantDeptChain` 变量，主后端 submit 目前传 null——长期应传真实部门链，让 n1/n2 兜底配置退居异常防线。

---

## 七、缺陷修复记录（2026-11-24 已全部修复并回归验证）

### BUG-02（阻断）审批权限点未入库 — ✅ 已修复

- **修复**：Flyway [V55__approval_permissions_and_approver_role.sql](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/resources/db/migration/V55__approval_permissions_and_approver_role.sql)
  - 12 个审批权限码入库（todo:view/approve/reject、done:view、mine:view、cc:view、start:submit、process:view/publish/disable、stats:view、binding:view/manage），source_id 挂对应父菜单（推导轨）
  - 新建「审批人」角色 ROLE_APPROVER（CUSTOM 类型），显式绑定全部审批权限码 + 挂「我的审批」菜单集（88/115/89/90/91/92/107，不含审批管理）
  - 6 个演示账号（dev_leader/dev_zhang/legal/vp/ceo/hr）挂 ROLE_APPROVER
  - 顺带 P-2：ROLE_SALES 补 `api:craftsman-application:create/update`
- **回归**：dev_leader 重新登录 → perms 含 `approval:*`（191 个权限点）→ 待办列表 200（此前 403）

### BUG-04（高）驳回不终止流程 — ✅ 已修复

- **修复**：[ApprovalService.java](file:///Users/xiongdongying/ai_project/yph-react/approval-server/src/main/java/com/material/approval/service/ApprovalService.java) `reject()` 终态驳回（无 targetNodeKey 或 `__start__`）不再走 `completeTask(false)`（BPMN 无驳回出线），改为 `terminateByReject()`：记意见 → 抄送 → `runtimeService.deleteProcessInstance` 终止 → `appr_business_link.status='rejected'` → 业务回调。退回历史节点路径（rejectToNode）不受影响。
- **回归**：
  - 38 号单（WA202611240003，卡在 n2_sales 在途）：dev_leader 驳回后，ACT_HI_PROCINST 落 END_TIME_=23:39:22、ACT_RU_TASK 活动任务=0、单据 status=rejected ✅
  - 新单 39 号（WA202611240004）：dev_leader 驳回后 status=rejected ✅（卡单清理即通过正常审批流程驳回完成）

### BUG-05（高）审批结果消息发给申请单 ID — ✅ 已修复

- **修复**：三处联动
  - V55 给 `craftsman_application` 加列 `applicant_user_id`
  - [CraftsmanApplication.java](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/entity/CraftsmanApplication.java) 加字段
  - [CraftsmanApplicationServiceImpl.java](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/service/impl/CraftsmanApplicationServiceImpl.java)：submit() 传 `UserContext` 当前登录人 userId 给 approval-server（替换原申请单 ID），回调用 `applicantUserId` 发消息（null 跳过）
- **回归**：admin 创建并提交 39 号单 → `applicant_user_id=1` 落库 → dev_leader 驳回 → notify_message id=29：`approval_result` **user_id=1**，占位符正确渲染「您的申请 WA202611240004 已审批完成，结果：不通过」（此前 id=21 user_id=37 收件人错误）

### BUG-01（低）详情接口漏返 approvalInstanceId — ✅ 已修复

- **修复**：[CraftsmanApplicationController.java](file:///Users/xiongdongying/ai_project/yph-react/material-system-server/src/main/java/com/material/server/controller/CraftsmanApplicationController.java) `toVO` 补 `approvalInstanceId` 映射。
- **回归**：`GET /api/craftsman-applications/37` 返回 `approvalInstanceId=7140555a-e813-11f1-bac3-864e3c91bc34` ✅

### 修复后遗留说明

| 项 | 状态 |
|----|------|
| 38 号单 | 已通过正常驳回终止（BUG-04 修复后清理完成），status=rejected |
| 39 号单 | 新增回归验证单（WA202611240004）：驳回终止 ✅ → 驳回后重提 pending（TC-03-08 复测 PASS）→ 撤回 → 编辑正常（业务 200）→ 最终 draft，可保留或删除 |
| notify_message id=21/26 | 旧缺陷数据（id=21 user_id=37 错误收件人、id=26 占位符未替换），无害可保留 |
| 审批人账号需重新登录 | approval-server 权限读 JWT 内固化 perms，修复后 6 个演示账号需重新登录才生效（主后端 60s 缓存无此问题） |
