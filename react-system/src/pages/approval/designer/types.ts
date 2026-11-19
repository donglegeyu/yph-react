/** 流程设计器类型定义（与后端设计 JSON 结构一一对应） */

export type NodeType = 'start' | 'approve' | 'cc' | 'condition' | 'end'

/** 审批人类型：member=指定成员，role=指定角色，dept_leader=直属主管（部门负责人），leader_chain=连续多级主管 */
export type AssigneeType = 'member' | 'role' | 'dept_leader' | 'leader_chain'

/** 审批方式：any=或签（任一人通过即过），all=会签（全部通过才过）；仅 member/leader_chain 可用 */
export type ApproveMode = 'any' | 'all'

/** 组织架构节点兜底规则（沿部门链找不到负责人时）：escalate=发起失败提示配置，transfer=转交指定成员，pass=节点自动通过 */
export type OrgFallback = 'escalate' | 'transfer' | 'pass'

/** 条件分支条件（挂主服务 amount 字段；最后一支为默认流，op/value 为 null） */
export type ConditionOp = '>' | '>=' | '<' | '<=' | '=='

export interface ConditionBranch {
  id: string
  name: string
  priority: number
  op: ConditionOp | null
  value: number | null
  nodes: DesignNode[]
}

export interface DesignNode {
  id: string
  type: NodeType
  name: string
  /** approve：审批人类型（成员/角色/直属主管/多级主管） */
  assigneeType?: AssigneeType
  assigneeIds?: number[]
  assigneeNames?: string[]
  roleCode?: string
  /** leader_chain：主管级别（1=直属主管，2=上上级…，沿部门链向上取第 N 级负责人） */
  leaderLevel?: number
  /** 组织架构节点兜底规则（部门链上负责人不足时） */
  fallback?: OrgFallback
  /** fallback=transfer 时的转交人 */
  fallbackUserIds?: number[]
  fallbackUserNames?: string[]
  /** approve：或签/会签 */
  mode?: ApproveMode
  /** approve：超时时限（小时），空=不参与超时统计 */
  timeoutHours?: number | null
  /** cc：抄送人 */
  ccIds?: number[]
  ccNames?: string[]
  /** condition：分支列表 */
  branches?: ConditionBranch[]
}

export interface DesignDoc {
  name: string
  nodes: DesignNode[]
}

/** 节点编辑路径：branchIndex = -1 表示主干；trunkIndex 指向主干上的条件节点；nodeIndex 为目标列表内的下标 */
export interface EditPath {
  trunkIndex: number
  branchIndex: number
  nodeIndex: number
}

export const OP_OPTIONS: { label: string; value: ConditionOp }[] = [
  { label: '大于', value: '>' },
  { label: '大于等于', value: '>=' },
  { label: '小于', value: '<' },
  { label: '小于等于', value: '<=' },
  { label: '等于', value: '==' },
]

export function genNodeId(): string {
  return 'node_' + Math.random().toString(36).slice(2, 8)
}

/** 按数组顺序重排分支优先级 */
export function normalizeDoc(doc: DesignDoc): DesignDoc {
  const nodes = doc.nodes.map((node) => {
    if (node.type !== 'condition' || !node.branches) return node
    return {
      ...node,
      branches: node.branches.map((branch, index) => ({ ...branch, priority: index + 1 })),
    }
  })
  return { ...doc, nodes }
}

/** 保存/发布前的轻量校验，返回第一个错误提示；通过返回 null */
export function validateDoc(doc: DesignDoc): string | null {
  if (!doc.name.trim()) return '请填写流程名称'
  const nodes = doc.nodes
  if (nodes.length < 2) return '请先设计流程节点'
  if (nodes[0].type !== 'start') return '第一个节点必须是开始节点'
  if (nodes[nodes.length - 1].type !== 'end') return '最后一个节点必须是结束节点'

  const check = (list: DesignNode[], inBranch: boolean): string | null => {
    for (const node of list) {
      if (inBranch && (node.type === 'start' || node.type === 'end')) {
        return `「${node.name}」不能出现在条件分支内`
      }
      if (node.type === 'approve') {
        if (node.assigneeType === 'role') {
          if (!node.roleCode?.trim()) return `审批节点「${node.name}」未指定角色`
        } else if (node.assigneeType === 'dept_leader' || node.assigneeType === 'leader_chain') {
          if (node.assigneeType === 'leader_chain'
            && (!node.leaderLevel || node.leaderLevel < 1 || node.leaderLevel > 20)) {
            return `审批节点「${node.name}」主管级别必须是 1-20 的整数`
          }
          if (node.fallback === 'transfer' && !node.fallbackUserIds?.length) {
            return `审批节点「${node.name}」兜底规则为转交时必须指定转交人`
          }
        } else if (!node.assigneeIds?.length) {
          return `审批节点「${node.name}」未指定审批人`
        }
      }
      if (node.type === 'condition') {
        if (!node.branches || node.branches.length < 2) {
          return `条件节点「${node.name}」至少需要 2 个分支`
        }
        for (let i = 0; i < node.branches.length; i++) {
          const branch = node.branches[i]
          if (!branch.name.trim()) return `条件节点「${node.name}」存在未命名的分支`
          if (!branch.nodes.length) return `分支「${branch.name}」内容为空`
          if (i < node.branches.length - 1 && (branch.op == null || branch.value == null)) {
            return `分支「${branch.name}」缺少条件表达式`
          }
          const err = check(branch.nodes, true)
          if (err) return err
        }
      }
    }
    return null
  }
  return check(nodes, false)
}
