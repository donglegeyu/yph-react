-- ============================================================
-- V53: 审批通知模板（待办到达 + 审批结果）
-- 1. 种子模板 approval_todo（审批节点到达，通知审批人）
-- 2. 种子模板 approval_result（审批终态结果，通知申请人）
-- 幂等：全部使用 WHERE NOT EXISTS，可安全重跑
-- 消费链路：
--   approval-server TASK_CREATED → /api/internal/notify/approval-todo → approval_todo 模板
--   material onApprovalFinished（approved/rejected）→ approval_result 模板
-- 约定：撤回（withdrawn）与免审直通（instanceId 为 null）不发结果通知
-- ============================================================

-- ---------- 1. 审批待办到达模板 ----------
INSERT INTO notify_message_template (code, name, type, content, status, remark, create_by)
SELECT 'approval_todo', '审批待办提醒', 2,
       '您有一笔审批待处理：{taskName}（{businessNo}），申请人为 {applicantName}。请前往「审批中心-待办任务」处理。{taskIdWatermark}',
       1, '审批节点到达时通知候选人/审批人；taskIdWatermark 为幂等水印占位符，勿删除', 'system'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM notify_message_template WHERE code = 'approval_todo' AND deleted = 0);

-- ---------- 2. 审批结果通知模板 ----------
INSERT INTO notify_message_template (code, name, type, content, status, remark, create_by)
SELECT 'approval_result', '审批结果通知', 2,
       '您的申请 {businessNo} 已审批完成，结果：{resultDesc}。请前往「我的申请」查看详情。',
       1, '审批通过/不通过时通知申请人；撤回与免审直通不发送', 'system'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM notify_message_template WHERE code = 'approval_result' AND deleted = 0);
