/** 流程设计器类型定义（与后端设计 JSON 结构一一对应） */

export type NodeType = 'start' | 'approve' | 'cc' | 'condition' | 'end'

/** 审批人类型：member=指定成员，role=指定角色，dept_leader=直属主管（部门负责人），leader_chain=连续多级主管，multi=多来源会审/或签 */
export type AssigneeType = 'member' | 'role' | 'dept_leader' | 'leader_chain' | 'multi'

/** 审批方式：any=或签（任一人通过即过），all=会签（全部通过才过）；member/leader_chain/multi 可用 */
export type ApproveMode = 'any' | 'all'

/** 组织架构节点兜底规则（沿部门链找不到负责人时）：escalate=发起失败提示配置，transfer=转交指定成员，pass=节点自动通过 */
export type OrgFallback = 'escalate' | 'transfer' | 'pass'

/** multi 节点的单个审批人来源 */
export type ApproverSource = 'dept_leader' | 'role' | 'member'
/** multi 节点的单个审批人来源：dept_leader 无附加字段；role 携带角色编码（沿组织链解析）；member 携带成员 id 列表 */
export interface ApproverRef {
  source: ApproverSource
  roleCode?: string
  assigneeIds?: number[]
}
/** multi 审批人来源下拉选项（配置抽屉与节点摘要共用） */
export const APPROVER_SOURCE_OPTIONS: { label: string; value: ApproverSource }[] = [
  { label: '部门负责人', value: 'dept_leader' },
  { label: '指定角色', value: 'role' },
  { label: '指定成员', value: 'member' },
]

/** 条件分支条件（field 为表单字段 key，缺省 amount；最后一支为默认流，op/value 为 null） */
export type ConditionOp = '>' | '>=' | '<' | '<=' | '==' | 'in'

/**
 * 条件可选字段预置项（设计器条件下拉的最小集）：
 * - amount：发起表单金额（运行时缺失按 0 兜底）
 * 发起人组织属性（姓名/部门/身份标签等）已归入「添加条件字段」弹窗的「组织管理（发起人属性）」来源，
 * 不再作为预置项，避免与该来源重复。
 */
export const CONDITION_FIELD_PRESETS = [
  { label: '申请金额（amount）', value: 'amount' },
]

/**
 * 系统枚举字段的兜底候选值字典（key 对齐条件字段 key）：
 * 候选值优先取添加字段时后端登记的 options，此字典仅兜底旧本机数据（options 缺失时）；
 * 命中后分支比较值由手动输入变为下拉选择，避免手输英文枚举出错（如身份标签应填 GROUP 而非中文公司名）。
 */
export const CONDITION_FIELD_ENUMS: Record<string, { label: string; value: string }[]> = {
  applicantOrgLevel: [
    { label: '总公司', value: 'GROUP' },
    { label: '专业公司', value: 'PRO' },
    { label: '省公司', value: 'PROVINCE' },
    { label: '分子公司', value: 'SUB' },
  ],
  applicantDeptType: [
    { label: '公司', value: 'COMPANY' },
    { label: '部门', value: 'DEPARTMENT' },
  ],
}

export interface ConditionBranch {
  id: string
  name: string
  priority: number
  op: ConditionOp | null
  /**
   * 数值/字符串值；op=in（属于，任一匹配）时为数组——一个分支可归组多个同类取值
   * （如「专业公司」分支匹配多个公司名），避免同类流程逐值重复配置
   */
  value: number | string | (number | string)[] | null
  nodes: DesignNode[]
}

export interface DesignNode {
  id: string
  type: NodeType
  name: string
  /** condition：整个条件节点共用的条件字段 key（缺省 amount），各分支仅存 op/value */
  field?: string | null
  /** approve：审批人类型（成员/角色/直属主管/多级主管） */
  assigneeType?: AssigneeType
  assigneeIds?: number[]
  assigneeNames?: string[]
  roleCode?: string
  /** multi：审批人来源列表（assigneeType=multi 时生效，多来源并行取人） */
  approvers?: ApproverRef[]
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

/**
 * 节点编辑路径：节点索引路径数组（奇数长度，末位为该层列表内的节点下标）。
 * 示例：[1] = 主干第 2 个节点；[1, 0, 2] = 主干第 2 个节点 → 其分支 0 → 分支内第 3 个节点；
 * [1, 0, 2, 1, 0] 以此类推支持任意深度嵌套条件分支。
 * 偶数位是节点下标，奇数位是分支下标（仅在穿过条件节点时出现）。
 */
export type EditPath = number[]

export const OP_OPTIONS: { label: string; value: ConditionOp }[] = [
  { label: '大于', value: '>' },
  { label: '大于等于', value: '>=' },
  { label: '小于', value: '<' },
  { label: '小于等于', value: '<=' },
  { label: '等于', value: '==' },
  { label: '属于（多值）', value: 'in' },
]

export function genNodeId(): string {
  return 'node_' + Math.random().toString(36).slice(2, 8)
}

/** 按数组顺序重排分支优先级（递归覆盖嵌套条件分支） */
export function normalizeDoc(doc: DesignDoc): DesignDoc {
  const walk = (nodes: DesignNode[]): DesignNode[] =>
    nodes.map((node) => {
      if (node.type !== 'condition' || !node.branches) return node
      return {
        ...node,
        branches: node.branches.map((branch, index) => ({
          ...branch,
          priority: index + 1,
          nodes: walk(branch.nodes),
        })),
      }
    })
  return { ...doc, nodes: walk(doc.nodes) }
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
        } else if (node.assigneeType === 'multi') {
          const refs = node.approvers ?? []
          if (!refs.length) return `审批节点「${node.name}」未配置审批人来源`
          for (let i = 0; i < refs.length; i++) {
            const ref = refs[i]
            if (ref.source === 'role' && !ref.roleCode?.trim()) {
              return `审批节点「${node.name}」第 ${i + 1} 个审批人来源未指定角色`
            }
            if (ref.source === 'member' && !ref.assigneeIds?.length) {
              return `审批节点「${node.name}」第 ${i + 1} 个审批人来源未指定成员`
            }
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
          if (i < node.branches.length - 1 && (branch.op == null || branch.value == null
            || branch.value === '' || !(node.field ?? 'amount').trim())) {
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
