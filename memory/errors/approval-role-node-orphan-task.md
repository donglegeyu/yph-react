# 审批角色节点（ROLE_*）产生无候选人孤儿任务

> Last updated: 2026-11-22

## 现象

驱动 craftsmanApplication 10 步演示流程时，`n5_tech 技术评估（ROLE_DEV）`、`n6_finance 财务审批（ROLE_FINANCE）` 等角色节点生成的任务 `ASSIGNEE_ = NULL` 且 `ACT_RU_IDENTITYLINK` 无任何 candidate 记录——所有真实用户（即使 role 匹配）的 `/api/approval/tasks/todo` 都看不到该任务，步骤卡死。

## 根因

approval-server 配置 `flowable.idm.enabled: false`（application.yml L28），Flowable IDM 引擎关闭，候选组（candidateGroup）无法解析到具体用户。BPMN 里 `${ROLE_DEV}` 之类的角色审批人没有被设计发布期/运行期转换成用户 ID 列表，任务直接落在组上，而组在 IDM 关闭后等于没人。

## 正确做法

- API 驱动演示/测试时，签发带 `perms: ["*"]` 的 JWT，`checkTaskPermission` 对 `hasPerm("*")` 直接放行（ApprovalService L391），以指定审批人身份（sub=用户ID、username=显示名）POST `/api/approval/tasks/{taskId}/approve`。
- 任务 ID 来源：只读 SQL `SELECT ID_ FROM ACT_RU_TASK WHERE PROC_INST_ID_='...' AND TASK_DEF_KEY_='n5_tech'`。
- 操作人记录取自 JWT 的 username claim → 节点 handlers 显示真实中文姓名（如 王研发、李财务），样式不受影响。
- 普通用户节点（固定列表 [12]/[13]…、部门链节点）正常出现在本人 todo，无需 `*`。

## 附带经验（API 驱动演示全流程）

1. 直连 `POST :8082/internal/instances`（头 `X-Callback-Key: internal-callback-key`）发起，**必须传 `applicantDeptChain`**（`[{deptId,deptName,level,leaderUserId}]` 本人部门→根），否则 OrgResolver 报 400「沿部门链未找到足够的审批负责人」。
2. 条件网关 `${amount > 5000}`：formData 里显式加 `amount`（CraftsmanCreateDTO 没有该字段，Jackson 不丢弃手动注入）。
3. python 环境无 jwt/requests：手写 HS256（hmac + hashlib + base64url），secret 默认 `yph-dev-secret-change-me-please-32bytes-min`，issuer 必须 `yph`，sub=userId 字符串。
4. 会签节点（mode=ALL 多实例）每个审批人各有一张任务，分别以本人身份 approve 后，节点 handlers 显示「王研发、张技术」多人样式。
