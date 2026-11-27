# E2E 测试用例 — 工匠申请审批闭环

> Last updated: 2026-11-24
> 范围：系统中心（分配账号）→ 工匠管理（工匠申请）→ 审批中心（审批流转）→ 消息中心（消息触达）
> 环境：前端 3001 / 主后端 8081 / approval-server 8082 / MySQL 3307（material_system_react + material_approval）

## 前置条件

| 项 | 值 |
|----|----|
| 管理员账号 | admin / admin123 |
| 审批流绑定 | business_type=craftsman_application → process_key=craftsmanApplication，approval_mode=required |
| 审批链（10 节点） | ①直属主管(dept_leader) → ②销售部(leader_chain) → ③资质初审(hr15+legal12) → ④技能评定会签(dev_leader8+dev_zhang9) → ⑤技术评估(role) → ⑥条件分支(保证金>5000→财务，否则抄送) → ⑦法务合规(legal12) → ⑧分管副总(vp13) → ⑨总经理(ceo14) → ⑩人事备案(hr15) |
| 消息模板 | approval_todo（任务到达，发审批人）/ approval_result（终态，发申请人） |

---

## TC-01 系统中心 — 用户管理（分配账号）

| 编号 | 用例 | 步骤 | 预期 |
|------|------|------|------|
| TC-01-01 | admin 登录 | POST /api/auth/login，admin/admin123 | code=200，返回 token、perms |
| TC-01-02 | 新建用户（分配账号） | POST /api/sys/users：username=testcraftsman01、密码、nickname、deptId=2(研发部)、roleIds | 创建成功，返回用户 id |
| TC-01-03 | 用户列表查询 | GET /api/sys/users?username=testcraftsman01 | 列表命中 1 条，字段完整 |
| TC-01-04 | 重复用户名拦截 | 再次创建同名用户 | 返回失败提示，不产生第二条记录 |
| TC-01-05 | 新账号首次登录 | POST /api/auth/login，testcraftsman01/创建时密码 | 登录成功，返回 token |
| TC-01-06 | 新账号角色生效 | 查询新用户角色/菜单权限 | 拥有所分配角色 |
| TC-01-07 | 重置密码 | PUT /api/sys/users/{id}/reset-password | 返回随机新密码；用旧密码登录失败、新密码登录成功 |
| TC-01-08 | 禁用账号 | PUT /api/sys/users/{id}/status {status:0} | 状态更新；禁用后登录被拒；恢复 status=1 后可登录 |
| TC-01-09 | UI 验证 | 浏览器 /user-management 列表可见新用户，新建抽屉表单可交互 | 列表/表单渲染正常 |

## TC-02 工匠管理 — 工匠申请

| 编号 | 用例 | 步骤 | 预期 |
|------|------|------|------|
| TC-02-01 | 创建申请草稿 | POST /api/craftsman-applications：applicationType=add、applicant、formData（姓名/手机号/身份证号/服务商等） | 创建成功，返回 id + applicationNo（WA+日期+流水），status=draft |
| TC-02-02 | 草稿列表查询 | GET /api/craftsman-applications?status=draft | 命中新草稿 |
| TC-02-03 | 编辑草稿 | PUT /api/craftsman-applications/{id}，修改 formData | 更新成功 |
| TC-02-04 | 提交审批 | PUT /api/craftsman-applications/{id}/submit | status→pending，产生审批实例（approval_instance_id 写入） |
| TC-02-05 | 重复提交拦截 | 对 pending 状态再次 submit | 报"当前状态不允许提交审批" |
| TC-02-06 | 审批实例核对 | material_approval.appr_business_link / ACT_HI_PROCINST | 存在该申请对应的流程实例 |
| TC-02-07 | UI 验证 | 浏览器 /craftsman-application 列表 + /craftsman-application/create 表单 | 列表显示状态"审批中"；详情页可查看 |

## TC-03 审批中心 — 审批流转

> 逐节点验证。每步先查 ACT_RU_TASK 确认实际 assignee，再用对应账号登录 approve。

| 编号 | 用例 | 步骤 | 预期 |
|------|------|------|------|
| TC-03-01 | 待办出现 | 首节点 assignee 登录，GET /api/approval/tasks/todo | 待办列表出现该申请任务 |
| TC-03-02 | 待办消息触达 | 同账号 GET /api/notify-messages/my | 收到 approval_todo 消息（type=2） |
| TC-03-03 | 逐节点通过 | 每个节点 POST /tasks/{taskId}/approve {comment} | 任务流转下一节点，无卡死 |
| TC-03-04 | 会签节点（④技能评定） | dev_leader 通过后查任务 | dev_zhang 未通过前流程不前进；两人都通过后流转 |
| TC-03-05 | 条件分支（⑥） | 按 formData 保证金金额判断走向 | 金额>5000 走财务审批；否则抄送财务 |
| TC-03-06 | 全链通过终态 | ⑩人事备案通过后查 craftsman_application | status=approved；ACT 流程实例结束 |
| TC-03-07 | 驳回场景（第二条申请） | 新建并提交第二条申请，首节点 reject {comment:"材料不全"} | status=rejected、reject_reason=comment；流程终止 |
| TC-03-08 | 驳回后重提 | 编辑 rejected 申请单重新 submit | 允许提交，status→pending |
| TC-03-09 | 已办/我发起/抄送 | GET /instances/mine 等 | 各列表记录与操作一致 |
| TC-03-10 | UI 验证 | 浏览器 /approval/todo 待办审批；/approval/instance-detail 查看流程图 | 流程图节点状态、处理记录正确 |

## TC-04 消息中心 — 消息触达

| 编号 | 用例 | 步骤 | 预期 |
|------|------|------|------|
| TC-04-01 | 审批人收到待办消息 | 审批人登录，GET /api/notify-messages/my | approval_todo 消息存在（排除申请人自己） |
| TC-04-02 | 申请人收到结果消息 | 提交人登录查消息 | approval_result 消息（通过/驳回各一条） |
| TC-04-03 | 申请人消息落库正确性 | 核对 notify_message.user_id 与申请人 | user_id 应为真实申请人；⚠️ 当前代码 submit 以申请单 id 作为 applicantId，需验证消息是否发给不存在用户（疑似缺陷点） |
| TC-04-04 | 未读数 | GET /unread-count | 与未读消息条数一致 |
| TC-04-05 | 单条已读 | PUT /read/{id} | read_status 更新，未读数减 1 |
| TC-04-06 | 全部已读 | PUT /read-all | 未读数归零 |
| TC-04-07 | UI 验证 | 浏览器 /message-center | 列表渲染、已读操作、未读角标正确 |

---

## 执行方式

1. API 主链路用 curl 脚本逐条执行（登录态隔离，每账号独立 token）。
2. 关键页面（用户管理、工匠申请、审批待办、消息中心）用浏览器 UI 复核。
3. 数据核对直接查 material_system_react / material_approval 两库。
