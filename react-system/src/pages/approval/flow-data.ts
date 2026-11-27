import type { ApprovalFlowData, ApprovalFlowStep, ApprovalTimelineRecord } from '@donglegeyu/company-ui'
import type { CurrentNode, FlowNodeItem, TaskTimelineItem } from './api'
import { parseFormData } from './business-renderers/GenericFormRenderer'

/** 统一视图模型：抹平 TaskDetail（待办）与 InstanceDetail（实例）差异 */
export interface NormalizedDetail {
  taskId?: string
  status: string
  title: string
  processName: string
  businessNo: string
  applicantName: string
  /** 当前节点：待办取 taskName，实例取 currentNodes 拼接 */
  currentNode: string
  startTime: string | null
  endTime: string | null
  formData: string | null
  timeline: TaskTimelineItem[]
  businessType: string | null
  businessId: number | null
  /** 驳回可退回节点（仅待办详情有值） */
  rejectTargets: { nodeKey: string; nodeName: string | null; operators: string | null }[]
  /** 流程图节点链（后端按 BPMN 顺序返回，解析失败时降级为已走节点） */
  nodeChain: FlowNodeItem[]
  /** 抄送人 */
  ccUsers: { id: number; name: string | null }[]
  /** 当前进行中的节点（含处理人 assigneeId，用于流程图显示处理人） */
  currentNodes: CurrentNode[]
}

export function normalizeInstance(raw: unknown): NormalizedDetail {
  const data = raw as {
    status: string
    title?: string | null
    processName?: string | null
    businessNo?: string | null
    applicantName?: string | null
    formData?: string | null
    startTime?: string | null
    endTime?: string | null
    currentNodes?: CurrentNode[]
    timeline?: TaskTimelineItem[]
    businessType?: string | null
    businessId?: number | null
    nodeChain?: FlowNodeItem[]
    ccUsers?: { id: number; name: string | null }[]
  }
  return {
    status: data.status,
    title: data.title || '',
    processName: data.processName || '',
    businessNo: data.businessNo || '',
    applicantName: data.applicantName || '',
    currentNode: (data.currentNodes || [])
      .map((node) => node.nodeName || node.nodeKey)
      .filter(Boolean)
      .join('、'),
    startTime: data.startTime ?? null,
    endTime: data.endTime ?? null,
    formData: data.formData ?? null,
    timeline: data.timeline || [],
    businessType: data.businessType ?? null,
    businessId: data.businessId ?? null,
    rejectTargets: [],
    nodeChain: data.nodeChain ?? [],
    ccUsers: data.ccUsers ?? [],
    currentNodes: data.currentNodes ?? [],
  }
}

/** userId → 姓名 映射（useSysUsers 全量用户表） */
export function userNameById(users: { id: number; realName?: string | null; nickname?: string | null; username: string }[]) {
  return new Map(users.map((user) => [user.id, user.realName || user.nickname || user.username || '']))
}

/** 流程图节点副标题：处理人 / 状态说明 */
export function flowNodeSub(
  node: FlowNodeItem,
  users: { id: number; realName?: string | null; nickname?: string | null; username: string }[],
): string | undefined {
  const handler = node.handlers.join('、')
  // 未开始节点：后端返回流程定义里静态配置的处理人 ID（仅"指定成员"类可预解析），映射为姓名显示预计审批人
  const pendingNames = node.handlers
    .map((h) => (/^\d+$/.test(h) ? userNameById(users).get(Number(h)) || '' : h))
    .filter(Boolean)
  if (node.status === 'active') return pendingNames.length ? `${pendingNames.join('、')} · 审批中` : '审批中'
  if (node.status === 'pending') return pendingNames.length ? `${pendingNames.join('、')} · 未开始` : '未开始'
  if (node.status === 'rejected') return handler || '已驳回'
  return handler || '已处理'
}

/** 耗时格式化：毫秒 → 人话 */
export function fmtDuration(ms: number | null | undefined): string {
  if (ms == null || ms < 0) return ''
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return '不到 1 分钟'
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return minutes % 60 ? `${hours} 小时 ${minutes % 60} 分钟` : `${hours} 小时`
  }
  const days = Math.floor(hours / 24)
  return hours % 24 ? `${days} 天 ${hours % 24} 小时` : `${days} 天`
}

/** 查看流程抽屉数据：流程图节点链 + 处理记录 + 抄送人（数据驱动，展示逻辑全部在 ApprovalFlowDrawer 内） */
export function buildFlowData(
  detail: NormalizedDetail,
  users: { id: number; realName?: string | null; nickname?: string | null; username: string }[],
): ApprovalFlowData {
  const steps: ApprovalFlowStep[] = [
    { key: '__start__', label: '发起人', status: 'done', sub: detail.applicantName || '-' },
  ]
  detail.nodeChain.forEach((node) => {
    const nodeName = node.nodeName || node.nodeKey
    steps.push({
      key: node.nodeKey,
      label: nodeName,
      status: node.status,
      sub: flowNodeSub(node, users),
    })
  })
  steps.push({
    key: '__end__',
    label: '结束',
    status: detail.status === 'rejected' ? 'rejected' : detail.status === 'running' ? 'pending' : 'done',
  })
  const timeline: ApprovalTimelineRecord[] = detail.timeline.map((item) => ({
    key: `${item.time ?? ''}-${item.taskName ?? ''}`,
    node: item.taskName ?? undefined,
    operator: item.operatorName ?? undefined,
    action: item.action ?? undefined,
    comment: item.comment,
    time: item.time,
  }))
  // 发起时提交的备注：formData 中常见备注类字段（有值才显示）
  const formDataObj = parseFormData(detail.formData)
  const submitNote = ['remark', 'reason', 'applyReason', 'applyRemark', 'memo', 'description']
    .map((key) => String(formDataObj[key] ?? '').trim())
    .find(Boolean)
  // 当前节点处理人（候选人任务 assigneeId 由后端从 IdentityLink 解析）
  const activeNode = detail.currentNodes.find((node) => (node.nodeName || '') === detail.currentNode)
  const activeAssignee = activeNode?.assigneeId
    ? userNameById(users).get(Number(activeNode.assigneeId.split(',')[0].trim())) || ''
    : ''
  return {
    applicantName: detail.applicantName,
    startTime: detail.startTime,
    endTime: detail.endTime,
    running: detail.status === 'running',
    steps,
    timeline,
    submitNote,
    activeNodeName: detail.status === 'running' && detail.currentNode ? detail.currentNode : undefined,
    activeAssignee: activeAssignee || undefined,
    ccUsers: detail.ccUsers.map((user) => user.name || '-'),
  }
}
