import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AuditOutlined,
  BranchesOutlined,
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  MailOutlined,
  PlusOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  CompanyButton,
  CompanyDropdown,
  CompanyInput,
  CompanyMessage,
  CompanyPopconfirm,
  CompanyTag,
  CompanyTooltip,
  DetailPageTemplate,
  FormPageTemplate,
} from '@donglegeyu/company-ui'
import {
  createProcessDesign,
  fetchProcessDesign,
  fetchProcessDesigns,
  fmtTime,
  publishProcessDesign,
  saveProcessDesign,
} from '../api'
import { useSysRoles } from '../useSysRoles'
import { NodeConfigDrawer } from './NodeConfigDrawer'
import type { ApproverRef, ConditionBranch, DesignDoc, DesignNode, EditPath, NodeType } from './types'
import { genNodeId, normalizeDoc, validateDoc } from './types'
import './designer.scss'

const NODE_META: Record<NodeType, { icon: ReactNode; color: string; bg: string; label: string }> = {
  start: { icon: <UserOutlined />, color: 'var(--ant-color-success)', bg: 'var(--ant-color-success-bg)', label: '开始' },
  approve: { icon: <AuditOutlined />, color: 'var(--ant-blue-6, #1677ff)', bg: 'var(--ant-blue-1, #e6f4ff)', label: '审批' },
  cc: { icon: <MailOutlined />, color: 'var(--ant-color-primary)', bg: 'var(--ant-color-primary-bg)', label: '抄送' },
  condition: { icon: <BranchesOutlined />, color: 'var(--ant-gold-6, #faad14)', bg: 'var(--ant-gold-1, #fffbe6)', label: '条件分支' },
  end: { icon: <CloseOutlined />, color: 'var(--ant-color-text-tertiary)', bg: 'var(--ant-color-fill-tertiary)', label: '结束' },
}

/** 条件分支图标色板：按嵌套深度循环取色，视觉区分不同层级的条件分支 */
const CONDITION_PALETTE = [
  { color: 'var(--ant-gold-6, #faad14)', bg: 'var(--ant-gold-1, #fffbe6)' },
  { color: 'var(--ant-geekblue-6, #2f54eb)', bg: 'var(--ant-geekblue-1, #f0f5ff)' },
  { color: 'var(--ant-cyan-6, #13c2c2)', bg: 'var(--ant-cyan-1, #e6fffb)' },
  { color: 'var(--ant-purple-6, #722ed1)', bg: 'var(--ant-purple-1, #f9f0ff)' },
]

/** multi 节点单个审批人来源摘要：dept_leader→部门负责人；role→角色名（缺角色表回退编码）；member→成员数 */
function approverRefText(ref: ApproverRef, roleNames?: Map<string, string>): string {
  if (ref.source === 'role') {
    return (ref.roleCode && roleNames?.get(ref.roleCode)) || ref.roleCode || '-'
  }
  if (ref.source === 'member') {
    const count = ref.assigneeIds?.length ?? 0
    return count ? `${count} 名指定成员` : '指定成员'
  }
  return '部门负责人'
}

function describeNode(node: DesignNode, roleNames?: Map<string, string>): string {
  if (node.type === 'start') return '发起申请'
  if (node.type === 'end') return '流程结束'
  if (node.type === 'approve') {
    if (node.assigneeType === 'role') return `角色：${node.roleCode || '-'}`
    if (node.assigneeType === 'dept_leader') return '直属主管（部门负责人）'
    if (node.assigneeType === 'leader_chain') {
      const fb = node.fallback === 'transfer' ? '，兜底转交' : node.fallback === 'pass' ? '，兜底自动通过' : ''
      return node.mode === 'all'
        ? `前 ${node.leaderLevel ?? 1} 级主管会签${fb}`
        : `第 ${node.leaderLevel ?? 1} 级主管${fb}`
    }
    if (node.assigneeType === 'multi') {
      const refs = node.approvers ?? []
      const summary = refs.length ? refs.map((ref) => approverRefText(ref, roleNames)).join('＋') : '未指定'
      return `${node.mode === 'all' ? '会审' : '或签'}：${summary}`
    }
    const names = node.assigneeNames?.length ? node.assigneeNames : (node.assigneeIds ?? []).map(String)
    return `${node.mode === 'all' ? '会签' : '或签'}：${names.length ? names.join('、') : '未指定'}`
  }
  if (node.type === 'cc') {
    const names = node.ccNames?.length ? node.ccNames : (node.ccIds ?? []).map(String)
    return `抄送给：${names.length ? names.join('、') : '未指定'}`
  }
  return `${node.branches?.length ?? 0} 个分支`
}

function buildInitialDoc(name = ''): DesignDoc {
  return {
    name,
    nodes: [
      { id: genNodeId(), type: 'start', name: '发起人' },
      { id: genNodeId(), type: 'end', name: '流程结束' },
    ],
  }
}

/** 新建流程默认名「流程名称NN」：已占用则自动递增（01→02→03…），避开流程定义重名 */
function nextDefaultName(existing: string[]): string {
  for (let i = 1; i <= 99; i++) {
    const candidate = `流程名称${String(i).padStart(2, '0')}`
    if (!existing.includes(candidate)) return candidate
  }
  return `流程名称${Date.now()}`
}

function parseDoc(json: string | null): DesignDoc {
  if (json) {
    try {
      const parsed = JSON.parse(json) as DesignDoc
      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length >= 2) {
        return { name: parsed.name ?? '', nodes: parsed.nodes }
      }
    } catch {
      return buildInitialDoc()
    }
  }
  return buildInitialDoc()
}

function defaultNode(type: NodeType): DesignNode {
  if (type === 'cc') {
    return { id: genNodeId(), type: 'cc', name: '抄送', ccIds: [], ccNames: [] }
  }
  if (type === 'condition') {
    return {
      id: genNodeId(),
      type: 'condition',
      name: '条件分支',
      branches: [
        { id: genNodeId(), name: '分支1', priority: 1, op: '>', value: null, nodes: [] },
        { id: genNodeId(), name: '默认', priority: 2, op: null, value: null, nodes: [] },
      ],
    }
  }
  return {
    id: genNodeId(),
    type: 'approve',
    name: '审批',
    assigneeType: 'member',
    mode: 'any',
    assigneeIds: [],
    assigneeNames: [],
  }
}

/**
 * 沿索引路径定位节点列表并做不可变更新。
 * listPath 为偶数长度（[节点下标, 分支下标, ...]，空数组 = 主干），指向目标列表；fn 应用在该列表上。
 */
function mutateListAt(
  nodes: DesignNode[],
  listPath: number[],
  fn: (list: DesignNode[]) => DesignNode[],
): DesignNode[] {
  if (listPath.length === 0) return fn(nodes)
  const [nodeIndex, branchIndex, ...rest] = listPath
  return nodes.map((node, index) => {
    if (index !== nodeIndex || node.type !== 'condition' || !node.branches) return node
    return {
      ...node,
      branches: node.branches.map((branch, bi) =>
        bi === branchIndex ? { ...branch, nodes: mutateListAt(branch.nodes, rest, fn) } : branch,
      ),
    }
  })
}

/** 沿索引路径定位单个节点并做不可变更新（nodePath 为奇数长度，末位为节点下标） */
function mapNodeAt(nodes: DesignNode[], nodePath: number[], fn: (node: DesignNode) => DesignNode): DesignNode[] {
  const [nodeIndex, ...rest] = nodePath
  return nodes.map((node, index) => {
    if (index !== nodeIndex) return node
    if (rest.length === 0) return fn(node)
    const [branchIndex, ...inner] = rest
    if (node.type !== 'condition' || !node.branches) return node
    return {
      ...node,
      branches: node.branches.map((branch, bi) =>
        bi === branchIndex ? { ...branch, nodes: mapNodeAt(branch.nodes, inner, fn) } : branch,
      ),
    }
  })
}

interface InsertButtonProps {
  types: NodeType[]
  onPick: (type: NodeType) => void
}

function InsertButton({ types, onPick }: InsertButtonProps) {
  const items = types.map((type) => ({
    key: type,
    label: (
      <span className="pd-insert-menu-item">
        <span className="pd-insert-menu-icon" style={{ color: NODE_META[type].color, background: NODE_META[type].bg }}>
          {NODE_META[type].icon}
        </span>
        {NODE_META[type].label}
      </span>
    ),
  }))
  return (
    <div className="pd-insert">
      <span className="pd-insert-line" />
      <CompanyDropdown trigger={['click']} menu={{ items, onClick: ({ key }) => onPick(key as NodeType) }}>
        <span className="pd-insert-btn">
          <PlusOutlined />
        </span>
      </CompanyDropdown>
      <span className="pd-insert-line" />
    </div>
  )
}

/** 查看态节点间连接线：竖线 + 向下箭头，标明流向（编辑态此位置是「+」插入按钮，兼做连线） */
function FlowArrow() {
  return (
    <div className="pd-flow-arrow" aria-hidden>
      <span className="pd-flow-arrow-line" />
      <span className="pd-flow-arrow-head" />
    </div>
  )
}

/** 在主干与分支内递归查找节点（查看态右侧信息面板用） */
function findNodeById(nodes: DesignNode[], nodeId: string): DesignNode | null {
  for (const node of nodes) {
    if (node.id === nodeId) return node
    if (node.type === 'condition' && node.branches) {
      for (const branch of node.branches) {
        const found = findNodeById(branch.nodes, nodeId)
        if (found) return found
      }
    }
  }
  return null
}

/** 查看态右侧信息面板字段（label + value 行）。第一期覆盖审批节点全部配置（直属主管审批等 4 种审批人类型）；
 *  其余类型（发起/结束/抄送/条件）先展示摘要，待样式认可后逐项细化 */
function buildPanelRows(node: DesignNode, roleNames?: Map<string, string>): { label: string; value: ReactNode }[] {
  const rows: { label: string; value: ReactNode }[] = [
    { label: '节点名称', value: node.name },
    { label: '节点类型', value: `${NODE_META[node.type].label}${node.type === 'approve' ? '节点' : ''}` },
  ]
  if (node.type === 'approve') {
    const typeLabels: Record<NonNullable<DesignNode['assigneeType']>, string> = {
      member: '指定成员',
      role: '指定角色',
      dept_leader: '直属主管',
      leader_chain: '连续多级主管',
      multi: '多来源会审/或签',
    }
    rows.push({ label: '审批人类型', value: typeLabels[node.assigneeType ?? 'member'] })
    if (node.assigneeType === 'member') {
      const names = node.assigneeNames?.length ? node.assigneeNames : (node.assigneeIds ?? []).map(String)
      rows.push({ label: '审批人', value: names.length ? names.join('、') : '未指定' })
      rows.push({ label: '审批方式', value: node.mode === 'all' ? '会签（全部通过才过）' : '或签（一人通过即过）' })
    } else if (node.assigneeType === 'role') {
      rows.push({ label: '角色编码', value: node.roleCode || '-' })
    } else if (node.assigneeType === 'dept_leader') {
      rows.push({ label: '审批人', value: '发起人直属部门的负责人' })
      rows.push({ label: '缺省规则', value: '负责人为空或与发起人相同时自动跳到上一级' })
    } else if (node.assigneeType === 'multi') {
      rows.push({ label: '审批方式', value: node.mode === 'all' ? '会审（全部通过才过）' : '或签（一人通过即过）' })
      const refs = node.approvers ?? []
      rows.push({
        label: '审批人来源',
        value: refs.length ? refs.map((ref) => approverRefText(ref, roleNames)).join('＋') : '未指定',
      })
    } else {
      rows.push({ label: '主管级别', value: `第 ${node.leaderLevel ?? 1} 级主管` })
      rows.push({ label: '审批方式', value: node.mode === 'all' ? '会签（各级主管全部通过才过）' : '或签（一人通过即过）' })
    }
    if (node.assigneeType === 'dept_leader' || node.assigneeType === 'leader_chain') {
      const fallbackLabels: Record<NonNullable<DesignNode['fallback']>, string> = {
        escalate: '发起失败',
        transfer: '转交指定成员',
        pass: '自动通过',
      }
      rows.push({ label: '找不到负责人时', value: fallbackLabels[node.fallback ?? 'escalate'] })
      if (node.fallback === 'transfer') {
        const names = node.fallbackUserNames?.length ? node.fallbackUserNames : (node.fallbackUserIds ?? []).map(String)
        rows.push({ label: '转交人', value: names.length ? names.join('、') : '未指定' })
      }
    }
    rows.push({ label: '超时时限', value: node.timeoutHours ? `${node.timeoutHours} 小时` : '未设置（不参与超时统计）' })
  } else {
    rows.push({ label: '配置摘要', value: describeNode(node, roleNames) })
  }
  return rows
}

interface NodeCardProps {
  node: DesignNode
  deletable: boolean
  /** 查看态 false：卡片不可点击进入节点配置 */
  editable: boolean
  /** 查看态：节点是否被选中（右侧信息面板联动高亮） */
  selected: boolean
  /** multi 节点摘要的角色编码→名称映射 */
  roleNames?: Map<string, string>
  onDelete: () => void
  onEdit: () => void
  /** 查看态：点击卡片在右侧信息面板展示该节点配置 */
  onSelect: () => void
}

function NodeCard({ node, deletable, editable, selected, roleNames, onDelete, onEdit, onSelect }: NodeCardProps) {
  const meta = NODE_META[node.type]
  return (
    <div
      className={`pd-node pd-node-${node.type}${selected ? ' pd-node-selected' : ''}`}
      onClick={editable ? onEdit : onSelect}
    >
      <span className="pd-node-icon" style={{ color: meta.color, background: meta.bg }}>
        {meta.icon}
      </span>
      <div className="pd-node-body">
        <div className="pd-node-name">{node.name}</div>
        <div className="pd-node-desc">{describeNode(node, roleNames)}</div>
      </div>
      {deletable && (
        <span className="pd-node-del" onClick={(e) => e.stopPropagation()}>
          <CompanyPopconfirm title="确定删除该节点？" onConfirm={onDelete}>
            <CloseOutlined />
          </CompanyPopconfirm>
        </span>
      )}
    </div>
  )
}

export function ProcessDesigner() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  // 查看态（/view/ 路由）：整页复用设计器样式只读展示，隐藏保存/发布/增删改全部编辑交互
  const readonly = location.pathname.includes('/view/')
  const isNew = id === 'new'

  const [designId, setDesignId] = useState<number | null>(null)
  const [processKey, setProcessKey] = useState('')
  // 新建未保存时允许自定义流程标识（约定式路由依赖它），保存后锁定
  const [keyDraft, setKeyDraft] = useState('')
  const [publishedVersion, setPublishedVersion] = useState(0)
  // 查看态信息卡片展示：最近一次发布成功的时间
  const [publishTime, setPublishTime] = useState<string | null>(null)
  const [doc, setDoc] = useState<DesignDoc>(buildInitialDoc)
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [editing, setEditing] = useState<{ node: DesignNode; path: EditPath } | null>(null)
  // 查看态：右侧信息面板当前选中的节点 id（点击流程图卡片联动）
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const selectedNode = selectedNodeId ? findNodeById(doc.nodes, selectedNodeId) : null
  // 标题就地编辑：点击编辑图标后流程名称变输入框（Enter/失焦提交，Esc 取消）
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  // multi 审批人来源「指定角色」的角色名解析（接口失败或无匹配时回退显示角色编码）
  const { roles } = useSysRoles()
  const roleNames = useMemo(
    () => new Map(roles.filter((role) => !!role.roleCode).map((role) => [role.roleCode, role.roleName])),
    [roles],
  )

  useEffect(() => {
    if (isNew) {
      // 新建态：拉流程定义列表生成默认名「流程名称01」（重名自动递增），输入框直接可保存
      fetchProcessDesigns()
        .then((res) => {
          if (res.code === 200 && res.data) {
            const defaultName = nextDefaultName(res.data.map((item) => item.name))
            setDoc(buildInitialDoc(defaultName))
            setNameDraft(defaultName)
          }
        })
        .catch(() => setDoc(buildInitialDoc()))
      return
    }
    fetchProcessDesign(Number(id))
      .then((res) => {
        if (res.code === 200 && res.data) {
          setDesignId(res.data.id)
          setProcessKey(res.data.processKey)
          setPublishedVersion(res.data.publishedVersion)
          setPublishTime(res.data.publishTime)
          const parsed = parseDoc(res.data.designJson)
          // designJson 内可能缺 name（脚本/接口直建的历史数据），以接口顶层 name（表列，权威）兜底
          setDoc({ ...parsed, name: res.data.name || parsed.name })
        } else {
          CompanyMessage.error(res.message || '流程设计加载失败')
        }
      })
      .catch(() => CompanyMessage.error('流程设计加载失败'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const insertNode = (path: EditPath, type: NodeType) => {
    const nodeIndex = path[path.length - 1] ?? 0
    setDoc((prev) => ({
      ...prev,
      nodes: mutateListAt(prev.nodes, path.slice(0, -1), (list) => {
        const next = [...list]
        next.splice(nodeIndex, 0, defaultNode(type))
        return next
      }),
    }))
  }

  const deleteNodeAt = (path: EditPath) => {
    const nodeIndex = path[path.length - 1] ?? -1
    setDoc((prev) => ({
      ...prev,
      nodes: mutateListAt(prev.nodes, path.slice(0, -1), (list) => list.filter((_, i) => i !== nodeIndex)),
    }))
  }

  const updateNode = (path: EditPath, next: DesignNode) => {
    const nodeIndex = path[path.length - 1] ?? -1
    setDoc((prev) => ({
      ...prev,
      nodes: mutateListAt(prev.nodes, path.slice(0, -1), (list) =>
        list.map((n, i) => (i === nodeIndex ? next : n)),
      ),
    }))
  }

  /** 新分支插入到默认分支（最后一支）之前；path 指向目标条件节点 */
  const addBranch = (path: EditPath) => {
    setDoc((prev) => ({
      ...prev,
      nodes: mapNodeAt(prev.nodes, path, (node) => {
        if (node.type !== 'condition' || !node.branches) return node
        const branches = [...node.branches]
        const newBranch: ConditionBranch = {
          id: genNodeId(),
          name: `分支${branches.length}`,
          priority: branches.length,
          op: null,
          value: null,
          nodes: [],
        }
        branches.splice(branches.length - 1, 0, newBranch)
        return { ...node, branches }
      }),
    }))
  }

  /** 删除分支；path 指向目标条件节点（分支数 ≤ 2 时不可删） */
  const deleteBranch = (path: EditPath, branchIndex: number) => {
    setDoc((prev) => ({
      ...prev,
      nodes: mapNodeAt(prev.nodes, path, (node) => {
        if (node.type !== 'condition' || !node.branches || node.branches.length <= 2) return node
        return { ...node, branches: node.branches.filter((_, bi) => bi !== branchIndex) }
      }),
    }))
  }

  /** 提交标题就地编辑的流程名称：空名称回退「流程设计」占位显示（保存时仍由 validateDoc 拦截） */
  const commitName = () => {
    setDoc((prev) => ({ ...prev, name: nameDraft.trim() }))
    setEditingName(false)
  }

  /** 校验并保存；silent 时不弹「保存成功」。返回草稿 id，失败返回 null */
  const doSave = async (silent = false): Promise<number | null> => {
    const err = validateDoc(doc)
    if (err) {
      CompanyMessage.warning(err)
      return null
    }
    setSaving(true)
    try {
      const name = doc.name.trim()
      const key = keyDraft.trim()
      if (key && !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)) {
        CompanyMessage.warning('流程标识必须以字母开头，只能包含字母、数字、下划线')
        return null
      }
      const designJson = JSON.stringify(normalizeDoc(doc))
      let targetId = designId
      if (targetId == null) {
        const created = await createProcessDesign(name, key || undefined)
        if (created.code !== 200 || !created.data?.id) {
          CompanyMessage.error(created.message || '保存失败')
          return null
        }
        targetId = created.data.id
        setDesignId(targetId)
        setProcessKey(created.data.processKey)
        navigate(`/approval/admin/process/design/${targetId}`, { replace: true })
      }
      const res = await saveProcessDesign(targetId, { name, designJson })
      if (res.code !== 200) {
        CompanyMessage.error(res.message || '保存失败')
        return null
      }
      if (!silent) CompanyMessage.success('保存成功')
      return targetId
    } catch {
      CompanyMessage.error('保存失败')
      return null
    } finally {
      setSaving(false)
    }
  }

  const doPublish = async () => {
    const savedId = await doSave(true)
    if (savedId == null) return
    setPublishing(true)
    try {
      const res = await publishProcessDesign(savedId)
      if (res.code !== 200 || !res.data) {
        CompanyMessage.error(res.message || '发布失败')
        return
      }
      setPublishedVersion(res.data.version)
      CompanyMessage.success(`发布成功：${res.data.name} v${res.data.version}`)
    } catch {
      CompanyMessage.error('发布失败')
    } finally {
      setPublishing(false)
    }
  }

  if (loading) {
    return (
      <div className="process-designer">
        <div className="pd-loading" />
      </div>
    )
  }

  const trunk = doc.nodes

  /** 渲染任意层节点：条件节点渲染分支卡片（分支内的嵌套条件节点递归展开），其余渲染普通节点卡片 */
  const renderTrunkNode = (node: DesignNode, path: EditPath, deletable: boolean, depth = 0) => {
    if (node.type === 'condition') {
      const branches = node.branches ?? []
      const palette = CONDITION_PALETTE[depth % CONDITION_PALETTE.length]
      return (
        <div className="pd-condition" key={node.id}>
          <div className="pd-condition-head" onClick={readonly ? undefined : () => setEditing({ node, path })}>
            <span className="pd-node-icon" style={{ color: palette.color, background: palette.bg }}>
              {NODE_META.condition.icon}
            </span>
            <span className="pd-condition-name">{node.name}</span>
            {node.field && <CompanyTag>{`按 ${node.field}`}</CompanyTag>}
            <CompanyTag>{`${branches.length} 个分支`}</CompanyTag>
            {!readonly && deletable && (
              <span className="pd-node-del" onClick={(e) => e.stopPropagation()}>
                <CompanyPopconfirm title="确定删除该节点？" onConfirm={() => deleteNodeAt(path)}>
                  <CloseOutlined />
                </CompanyPopconfirm>
              </span>
            )}
          </div>
          <div className="pd-branches">
            {branches.map((branch, bi) => (
              <div className="pd-branch" key={branch.id}>
                {!readonly && branches.length > 2 && (
                  <span className="pd-branch-del" onClick={(e) => e.stopPropagation()}>
                    <CompanyPopconfirm title="确定删除该分支？" onConfirm={() => deleteBranch(path, bi)}>
                      <CloseOutlined />
                    </CompanyPopconfirm>
                  </span>
                )}
                <div className="pd-branch-head" onClick={readonly ? undefined : () => setEditing({ node, path })}>
                  <span className="pd-branch-priority">{`优先级${branch.priority}`}</span>
                  <span className="pd-branch-name">{branch.name}</span>
                </div>
                <span className="pd-branch-cond">
                  {branch.op == null
                    ? '默认分支'
                    : branch.op === 'in'
                      ? `属于 ${Array.isArray(branch.value) ? branch.value.join('、') : branch.value ?? ''}`
                      : `${branch.op} ${branch.value ?? ''}`}
                </span>
                <div className="pd-branch-body">
                  {branch.nodes.map((branchNode, ni) => (
                    <Fragment key={branchNode.id}>
                      {readonly ? (
                        <FlowArrow />
                      ) : (
                        <InsertButton
                          types={['approve', 'cc', 'condition']}
                          onPick={(type) => insertNode([...path, bi, ni], type)}
                        />
                      )}
                      {branchNode.type === 'condition' ? (
                        renderTrunkNode(branchNode, [...path, bi, ni], branch.nodes.length > 1, depth + 1)
                      ) : (
                        <NodeCard
                          node={branchNode}
                          deletable={!readonly && branch.nodes.length > 1}
                          editable={!readonly}
                          selected={readonly && selectedNodeId === branchNode.id}
                          roleNames={roleNames}
                          onDelete={() => deleteNodeAt([...path, bi, ni])}
                          onEdit={() => setEditing({ node: branchNode, path: [...path, bi, ni] })}
                          onSelect={() => setSelectedNodeId(branchNode.id)}
                        />
                      )}
                    </Fragment>
                  ))}
                  {readonly ? (
                    branch.nodes.length === 0 && <FlowArrow />
                  ) : (
                    <InsertButton
                      types={['approve', 'cc', 'condition']}
                      onPick={(type) => insertNode([...path, bi, branch.nodes.length], type)}
                    />
                  )}
                </div>
              </div>
            ))}
            {!readonly && (
              <div className="pd-branch-add" onClick={() => addBranch(path)}>
                + 添加分支
              </div>
            )}
          </div>
        </div>
      )
    }
    return (
      <NodeCard
        key={node.id}
        node={node}
        deletable={deletable}
        editable={!readonly}
        selected={readonly && selectedNodeId === node.id}
        roleNames={roleNames}
        onDelete={() => deleteNodeAt(path)}
        onEdit={() => setEditing({ node, path })}
        onSelect={() => setSelectedNodeId(node.id)}
      />
    )
  }

  // 查看态：DetailPageTemplate basic 形态——页名「流程定义详情」+ 右上编辑按钮，
  // 流程名称/发布版本/流程标识放独立信息小卡片，流程画布与右侧节点信息面板原样保留
  if (readonly) {
    return (
      <DetailPageTemplate
        title="流程定义详情"
        showBack
        onBack={() => navigate('/approval/admin/process')}
        primaryName={doc.name || '未命名流程'}
        tags={
          publishedVersion > 0
            ? [{ text: `已发布 v${publishedVersion}`, variant: 'volcano' }]
            : undefined
        }
        infoFields={[
          { label: '流程标识', value: processKey || '--' },
          { label: '发布时间', value: publishTime ? fmtTime(publishTime) : '未发布' },
        ]}
        titleActions={
          <CompanyButton
            type="primary"
            onClick={() => navigate(`/approval/admin/process/design/${designId ?? id}`)}
          >
            编辑
          </CompanyButton>
        }
      >
        <div className="process-designer pd-readonly">
          <div className="pd-view-layout">
            <div className="pd-canvas">
              <div className="pd-flow">
                {trunk.map((node, index) => (
                  <Fragment key={node.id}>
                    {index > 0 && <FlowArrow />}
                    {renderTrunkNode(node, [index], false)}
                  </Fragment>
                ))}
              </div>
            </div>
            <div className="pd-view-divider" aria-hidden />
            <aside className="pd-info-panel">
              {selectedNode ? (
                <>
                  <div className="pd-info-panel-head">
                    <span
                      className="pd-node-icon"
                      style={{ color: NODE_META[selectedNode.type].color, background: NODE_META[selectedNode.type].bg }}
                    >
                      {NODE_META[selectedNode.type].icon}
                    </span>
                    <span className="pd-info-panel-title">{selectedNode.name}</span>
                  </div>
                  <div className="pd-info-panel-body">
                    {buildPanelRows(selectedNode, roleNames).map((row) => (
                      <div className="pd-info-row" key={row.label}>
                        <span className="pd-info-label">{row.label}</span>
                        <span className="pd-info-value">{row.value}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="pd-info-empty">点击左侧流程图中的节点，查看该节点的配置信息</div>
              )}
            </aside>
          </div>
        </div>
      </DetailPageTemplate>
    )
  }

  return (
    <FormPageTemplate
      title=""
      titleExtra={
        <>
          {editingName ? (
            <CompanyInput
              className="pd-name-edit-input"
              value={nameDraft}
              maxLength={64}
              autoFocus
              onPressEnter={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditingName(false)
              }}
              onChange={(e) => setNameDraft(e.target.value)}
              suffix={
                <CompanyTooltip title="确定">
                  <span
                    className="pd-name-edit-icon"
                    onClick={commitName}
                    onKeyDown={(e) => e.key === 'Enter' && commitName()}
                    role="button"
                    aria-label="确定"
                  >
                    <CheckOutlined />
                  </span>
                </CompanyTooltip>
              }
            />
          ) : (
            <span className="pd-name-display">
              {doc.name.trim() && <span className="pd-name-text">{doc.name.trim()}</span>}
              <CompanyTooltip title="编辑流程名称">
                <span
                  className="pd-name-edit-icon"
                  onClick={() => {
                    setNameDraft(doc.name)
                    setEditingName(true)
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (setNameDraft(doc.name), setEditingName(true))}
                  role="button"
                  aria-label="编辑流程名称"
                >
                  <EditOutlined />
                </span>
              </CompanyTooltip>
            </span>
          )}
          <div className="pd-topbar-meta">
            {designId == null ? (
              <CompanyInput
                className="pd-name-input"
                variant="borderless"
                value={keyDraft}
                maxLength={64}
                placeholder="流程标识(可选,如 craftsmanApplication)"
                onChange={(e) => setKeyDraft(e.target.value)}
              />
            ) : (
              processKey && <span className="pd-meta-key">{processKey}</span>
            )}
            {publishedVersion > 0 && <CompanyTag color="processing">{`已发布 v${publishedVersion}`}</CompanyTag>}
          </div>
        </>
      }
      showBack
      onBack={() => navigate('/approval/admin/process')}
      contentWrapped={false}
      contentClassName="process-designer"
      footer={
        <div className="pd-footer">
          <CompanyButton onClick={() => doSave()} loading={saving}>
            保存
          </CompanyButton>
          <CompanyButton type="primary" onClick={doPublish} loading={publishing}>
            发布
          </CompanyButton>
        </div>
      }
    >
      <div className="pd-canvas">
        <div className="pd-flow">
          {trunk.map((node, index) => (
            <Fragment key={node.id}>
              {index > 0 && (
                <InsertButton
                  types={['approve', 'cc', 'condition']}
                  onPick={(type) => insertNode([index], type)}
                />
              )}
              {renderTrunkNode(node, [index], index > 0 && index < trunk.length - 1)}
            </Fragment>
          ))}
        </div>
      </div>
      <NodeConfigDrawer
        open={!!editing}
        node={editing?.node ?? null}
        onClose={() => setEditing(null)}
        onSubmit={(next) => {
          if (editing) updateNode(editing.path, next)
          setEditing(null)
        }}
      />
    </FormPageTemplate>
  )
}
