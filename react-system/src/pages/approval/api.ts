import request, { get, post, put, del } from '@/utils/request'

const BASE = '/api/approval'

/** 后端返回 ISO 本地时间，列表统一展示为 yyyy-MM-dd HH:mm:ss */
export function fmtTime(value?: string | null): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '-'
}

export interface PageData<T> {
  list: T[]
  total: number
  pageNum: number
  pageSize: number
}

export interface TaskItem {
  taskId: string
  taskName: string
  processInstanceId: string
  processName: string | null
  businessName: string | null
  title: string | null
  applicantName: string | null
  applicantDeptName: string | null
  createTime: string | null
  startTime: string | null
  prevTaskName: string | null
  prevOperatorName: string | null
}

export interface TaskTimelineItem {
  taskName: string | null
  action: string | null
  operatorName: string | null
  comment: string | null
  time: string | null
}

/** 驳回可选目标（nodeKey 为 __start__ 表示退回发起人） */
export interface RejectTarget {
  nodeKey: string
  nodeName: string | null
  operators: string | null
}

export interface TaskDetail {
  taskId: string
  taskName: string
  processInstanceId: string
  processName: string | null
  title: string | null
  businessNo: string | null
  businessType: string | null
  businessId: number | null
  applicantId: number | null
  applicantName: string | null
  status: string | null
  formData: string | null
  createTime: string | null
  timeline: TaskTimelineItem[]
  rejectTargets?: RejectTarget[]
  nodeChain?: FlowNodeItem[]
  ccUsers?: CcUserItem[]
  currentNodes?: CurrentNode[]
}

export interface InstanceItem {
  instanceId: string
  processName: string | null
  title: string | null
  businessNo: string | null
  status: string
  startTime: string | null
  endTime: string | null
}

export interface DoneItem {
  taskId: string
  processInstanceId: string
  processName: string | null
  title: string | null
  action: string
  comment: string | null
  handleTime: string | null
}

export interface ProcessDefItem {
  id: string
  key: string
  name: string | null
  version: number
  deploymentId: string
  deployTime: string | null
  suspended: boolean
}

export interface CurrentNode {
  nodeKey: string
  nodeName: string | null
  /** 处理人 userId；或签候选人/会签多实例时为逗号分隔多值 */
  assigneeId: string | null
}

/** 流程图节点：done 已处理 / active 审批中 / pending 未到达 / rejected 已驳回 */
export interface FlowNodeItem {
  nodeKey: string
  nodeName: string | null
  status: 'done' | 'active' | 'pending' | 'rejected'
  handlers: string[]
  time: string | null
  durationMs: number | null
  /** 节点最近一次操作的审批意见（未操作为空） */
  comment?: string | null
}

export interface CcUserItem {
  id: number
  name: string | null
}

export interface InstanceDetail {
  instanceId: string
  processName: string | null
  title: string | null
  businessNo: string | null
  businessType: string | null
  businessId: number | null
  applicantName: string | null
  status: string
  formData: string | null
  startTime: string | null
  endTime: string | null
  currentNodes: CurrentNode[]
  timeline: TaskTimelineItem[]
  nodeChain?: FlowNodeItem[]
  ccUsers?: CcUserItem[]
}

export interface CcItem {
  id: number
  instanceId: string
  title: string | null
  businessNo: string | null
  status: string
  receiverName: string | null
  readStatus: number
  createTime: string | null
}

export interface SysUserItem {
  id: number
  username: string
  nickname: string | null
  realName: string | null
  deptName: string | null
}

export interface SysUserOption {
  label: string
  value: number
}

export interface SysRoleItem {
  id: number
  roleName: string
  roleCode: string
}

/** 审批实例状态展示元数据（列表 Tag 与详情抽屉共用），取值来自 appr_business_link.status */
export const INSTANCE_STATUS_META: Record<
  string,
  { text: string; color: 'processing' | 'success' | 'error' | 'default' }
> = {
  running: { text: '进行中', color: 'processing' },
  approved: { text: '已完成', color: 'success' },
  rejected: { text: '已驳回', color: 'error' },
  withdrawn: { text: '已撤回', color: 'default' },
}

/** 审批动作文案映射（时间线与已办列表共用） */
export function actionText(action: string | null): string {
  if (action === 'approve') return '同意'
  if (action === 'reject') return '驳回'
  if (action === 'reject_back') return '退回节点'
  if (action === 'transfer') return '转办'
  if (action === 'add_sign') return '加签'
  return action || '-'
}

/** 用户列表转下拉选项：显示名（账号） */
export function toUserOptions(users: SysUserItem[]): SysUserOption[] {
  return users.map((user) => ({
    value: user.id,
    label: `${user.realName || user.nickname || user.username}（${user.username}）`,
  }))
}

export async function fetchTodo(params: {
  pageNum: number
  pageSize: number
  keyword?: string
  applicantName?: string
  businessName?: string
  title?: string
  taskName?: string
  createTimeFrom?: string
  createTimeTo?: string
}) {
  return get<PageData<TaskItem>>(`${BASE}/tasks/todo`, params)
}

export async function fetchTaskDetail(taskId: string) {
  return get<TaskDetail>(`${BASE}/tasks/${taskId}`)
}

export async function approveTask(
  taskId: string,
  comment: string,
  ccUserIds?: number[],
  ccUserNames?: string[],
) {
  return post<null>(`${BASE}/tasks/${taskId}/approve`, { comment, ccUserIds, ccUserNames })
}

/** 驳回：targetNodeKey 为空=终止流程；__start__=退回发起人；其余=退回到该节点继续流转 */
export async function rejectTask(
  taskId: string,
  comment: string,
  targetNodeKey?: string,
  ccUserIds?: number[],
  ccUserNames?: string[],
) {
  return post<null>(`${BASE}/tasks/${taskId}/reject`, { comment, targetNodeKey, ccUserIds, ccUserNames })
}

export async function fetchMine(params: {
  pageNum: number
  pageSize: number
  status?: string
  processName?: string
  title?: string
  businessNo?: string
  startTimeFrom?: string
  startTimeTo?: string
  endTimeFrom?: string
  endTimeTo?: string
}) {
  return get<PageData<InstanceItem>>(`${BASE}/instances/mine`, params)
}

export async function fetchDone(params: {
  pageNum: number
  pageSize: number
  processName?: string
  title?: string
  myAction?: string
  comment?: string
  handleTimeFrom?: string
  handleTimeTo?: string
}) {
  return get<PageData<DoneItem>>(`${BASE}/instances/done`, params)
}

export async function startInstance(data: {
  title: string
  reason?: string
  amount?: number
  ccUserIds?: number[]
}) {
  return post<{ instanceId: string; businessNo: string }>(`${BASE}/instances`, data)
}

export async function fetchProcessDefinitions(params: {
  name?: string
  suspended?: string
  deployTimeFrom?: string
  deployTimeTo?: string
} = {}) {
  return get<ProcessDefItem[]>(`${BASE}/process-definitions`, params)
}

/** 流程图：PNG 裸字节（非 ApiResult 包装），以 blob 返回 */
export async function fetchProcessDefinitionDiagram(definitionId: string): Promise<Blob> {
  const res = await request.get<Blob>(`${BASE}/process-definitions/${definitionId}/diagram`, {
    responseType: 'blob',
  })
  return res.data
}

export function fetchProcessDefinitionXml(definitionId: string) {
  return get<string>(`${BASE}/process-definitions/${definitionId}/xml`)
}

export async function suspendProcessDefinition(definitionId: string) {
  return put<null>(`${BASE}/process-definitions/${definitionId}/suspend`, {})
}

export async function activateProcessDefinition(definitionId: string) {
  return put<null>(`${BASE}/process-definitions/${definitionId}/activate`, {})
}

export async function deleteProcessDeployment(deploymentId: string, cascade = false) {
  return del<null>(`${BASE}/process-definitions/deployments/${deploymentId}?cascade=${cascade}`)
}

export interface DeployResult {
  id: string
  key: string
  name: string
  version: number
}

export interface ProcessDesignItem {
  id: number
  processKey: string
  name: string
  designJson: string | null
  publishedVersion: number
  /** 最近一次发布成功的时间（ISO 字符串），从未发布为 null */
  publishTime: string | null
  updateTime: string | null
  /** 步骤 = 发起人走到结束的步数 - 1（最长路径），未设计为 null */
  steps: number | null
}

export async function fetchProcessDesigns() {
  return get<ProcessDesignItem[]>(`${BASE}/process-designs`)
}

export async function fetchProcessDesign(id: number) {
  return get<ProcessDesignItem>(`${BASE}/process-designs/${id}`)
}

export async function createProcessDesign(name: string, processKey?: string) {
  return post<ProcessDesignItem>(`${BASE}/process-designs`, { name, processKey: processKey || undefined })
}

export async function saveProcessDesign(id: number, data: { name?: string; designJson?: string }) {
  return put<ProcessDesignItem>(`${BASE}/process-designs/${id}`, data)
}

export async function publishProcessDesign(id: number) {
  return post<DeployResult>(`${BASE}/process-designs/${id}/publish`, {})
}


export async function fetchInstanceDetail(instanceId: string) {
  return get<InstanceDetail>(`${BASE}/instances/${instanceId}`)
}

export async function withdrawInstance(instanceId: string, comment?: string) {
  return post<null>(`${BASE}/instances/${instanceId}/withdraw`, comment ? { comment } : {})
}

export async function urgeInstance(instanceId: string) {
  return post<null>(`${BASE}/instances/${instanceId}/urge`, {})
}

export async function transferTask(taskId: string, targetId: number, targetName: string, comment?: string) {
  return post<null>(`${BASE}/tasks/${taskId}/transfer`, { targetId, targetName, comment })
}

export async function addSignTask(taskId: string, targetId: number, targetName: string, comment?: string) {
  return post<null>(`${BASE}/tasks/${taskId}/add-sign`, { targetId, targetName, comment })
}

export async function fetchCcMine(params: {
  pageNum: number
  pageSize: number
  title?: string
  businessNo?: string
  status?: string
  readStatus?: number
  createTimeFrom?: string
  createTimeTo?: string
}) {
  return get<PageData<CcItem>>(`${BASE}/cc/mine`, params)
}

export async function markCcRead(id: number) {
  return post<null>(`${BASE}/cc/${id}/read`, {})
}

/** 主服务用户列表（转办/加签/抄送选人共用），一次拉取后本地搜索过滤。
 *  SysUserController 返回分页对象 {list, total,...}，此处解包为数组供选人组件直接消费 */
export async function fetchSysUsers(params: { pageNum?: number; pageSize?: number; username?: string } = {}) {
  const res = await get<PageData<SysUserItem>>('/api/sys/users', { pageNum: 1, pageSize: 200, ...params })
  const list = Array.isArray(res.data) ? res.data : (res.data?.list ?? [])
  return { ...res, data: list }
}

/** 主服务全部角色列表（multi 审批人来源「指定角色」下拉与节点摘要角色名解析共用） */
export async function fetchSysRoles() {
  return get<SysRoleItem[]>('/api/sys/roles/all')
}

export interface StatsOverview {
  todoCount: number
  runningCount: number
  approvedCount: number
  rejectedCount: number
  withdrawnCount: number
  monthStarted: number
  avgDurationHours: number | null
}

export interface ProcessStat {
  defKey: string
  defName: string | null
  total: number
  running: number
  approved: number
  rejected: number
  withdrawn: number
  avgDurationHours: number | null
}

export interface TrendPoint {
  date: string
  started: number
  completed: number
}

/** 统计筛选参数：companyId=公司（部门树顶级节点 id），period=month/quarter/year */
export interface StatsFilter {
  companyId?: number
  period?: 'month' | 'quarter' | 'year'
}

export async function fetchStatsOverview(filter?: StatsFilter) {
  return get<StatsOverview>(`${BASE}/stats/overview`, {
    companyId: filter?.companyId,
    period: filter?.period,
  })
}

export async function fetchStatsByProcess(filter?: StatsFilter) {
  return get<ProcessStat[]>(`${BASE}/stats/by-process`, {
    companyId: filter?.companyId,
    period: filter?.period,
  })
}

export async function fetchStatsTrend(days = 14, filter?: StatsFilter) {
  return get<TrendPoint[]>(`${BASE}/stats/trend`, {
    days,
    companyId: filter?.companyId,
  })
}

/** 待办任务页统计卡片（当前用户维度，登录即可） */
export interface MyCards {
  myTodoCount: number
  approachingOverdueCount: number
  overdueCount: number
  submitFailCount: number
}

export async function fetchMyCards() {
  return get<MyCards>(`${BASE}/stats/my-cards`)
}

// ---------------- 业务流程配置（审批绑定管理） ----------------

export interface BusinessBindingItem {
  id: number
  businessType: string
  businessName: string
  processKey: string | null
  approvalMode: 'required' | 'optional'
  enabled: boolean
  remark: string | null
  entryPath: string | null
  titleTemplate: string | null
  updateTime: string | null
}

/** 绑定列表 */
export async function fetchBusinessBindings(params: {
  keyword?: string
  businessName?: string
  businessType?: string
  processKey?: string
  approvalMode?: string
  enabled?: string
  updateTimeFrom?: string
  updateTimeTo?: string
} = {}) {
  return get<BusinessBindingItem[]>(`${BASE}/business-bindings`, params)
}

/** 保存绑定：有 id/匹配 businessType 时更新，否则新增 */
export async function saveBusinessBinding(data: {
  businessType: string
  businessName: string
  processKey?: string | null
  approvalMode: 'required' | 'optional'
  enabled: boolean
  entryPath?: string | null
  remark?: string | null
  titleTemplate?: string | null
}) {
  return post<BusinessBindingItem>(`${BASE}/business-bindings`, data)
}

export async function toggleBusinessBinding(id: number, enabled: boolean) {
  return put<null>(`${BASE}/business-bindings/${id}/enabled`, { enabled })
}

/**
 * 业务类型可用于申请标题模板的表单字段（key 与业务提交审批的 formData 对齐）。
 * options：枚举字段候选值编码（逗号分隔项、等号分隔值与标签，如 "self=自采,central=集采"），
 * 设计器条件分支据此渲染比较值下拉；自由文本/数值字段不携带。
 */
export interface BusinessTitleField {
  key: string
  label: string
  options?: string
}

/** 主服务业务类型选项（fields 为该业务可用于标题模板的表单字段） */
export interface BusinessTypeOption {
  value: string
  label: string
  fields?: BusinessTitleField[]
}

/** 主服务已注册回调处理器的业务类型白名单（新增绑定下拉用） */
export async function fetchRegisteredBusinessTypes() {
  return get<BusinessTypeOption[]>('/api/internal/approval-business-types')
}

/** 发起审批入口卡片：白名单 ∪ 绑定配置 + 我的进行中数量 */
export interface StartEntryItem {
  businessType: string
  businessName: string
  processKey: string | null
  approvalMode: 'required' | 'optional' | null
  enabled: boolean
  entryPath: string | null
  runningCount: number
}

export async function fetchStartEntries() {
  return get<StartEntryItem[]>(`${BASE}/business-bindings/start-entries`)
}
