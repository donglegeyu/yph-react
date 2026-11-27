import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  DrawerFormTemplate,
  CompanyButton,
  CompanyForm,
  CompanyInput,
  CompanyInputNumber,
  CompanyMessage,
  CompanyModal,
  CompanyRadio,
  CompanySelect,
  CompanyTag,
} from '@donglegeyu/company-ui'
import { theme } from 'antd'
import { useSysRoles } from '../useSysRoles'
import { useSysUsers } from '../useSysUsers'
import {
  fetchRegisteredBusinessTypes,
  toUserOptions,
  type BusinessTitleField,
  type BusinessTypeOption,
  type SysUserOption,
} from '../api'
import type { ApproverRef, ApproverSource, ConditionOp, DesignNode } from './types'
import { APPROVER_SOURCE_OPTIONS, CONDITION_FIELD_ENUMS, CONDITION_FIELD_PRESETS, OP_OPTIONS, genNodeId } from './types'
import './designer.scss'

type DrawerValues = {
  name: string
  assigneeType?: 'member' | 'role' | 'dept_leader' | 'leader_chain' | 'multi'
  mode?: 'any' | 'all'
  assigneeIds?: number[]
  roleCode?: string
  approvers?: { source?: ApproverSource; roleCode?: string; assigneeIds?: number[] }[]
  leaderLevel?: number
  fallback?: 'escalate' | 'transfer' | 'pass'
  fallbackUserIds?: number[]
  timeoutHours?: number
  field?: string
  ccIds?: number[]
  branches?: { name: string; op: string | null; value: number | string | (number | string)[] | null }[]
}

const TYPE_TITLE: Record<string, string> = {
  start: '发起人节点',
  approve: '审批节点',
  cc: '抄送节点',
  condition: '条件分支',
  end: '结束节点',
}

type BranchFormValue = number | string | (number | string)[] | null | undefined

/** 分支值归一化：in（属于）→ 去空白后的数组；其余 op → 单值（误传数组时取首项兜底） */
function normalizeBranchValue(op: string | null, value: BranchFormValue): number | string | (number | string)[] | null {
  if (op === 'in') {
    const list = (Array.isArray(value) ? value : value == null ? [] : [value])
      .map((item) => (typeof item === 'string' ? item.trim() : item))
      .filter((item) => item !== '' && item !== null && item !== undefined)
    return list.length ? list : null
  }
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

/** 条件字段自定义选项：存浏览器本地（localStorage），仅本机生效；预置项见 types.ts CONDITION_FIELD_PRESETS */
type CustomConditionField = { name: string; key: string; options?: string }

/** 解析后端下发的枚举候选值编码（"self=自采,central=集采"）为下拉选项；空/格式非法返回 undefined 走兜底 */
function parseFieldOptions(options?: string): { label: string; value: string }[] | undefined {
  if (!options?.trim()) return undefined
  const parsed = options
    .split(',')
    .map((item) => {
      const eq = item.indexOf('=')
      return eq <= 0 ? null : { value: item.slice(0, eq).trim(), label: item.slice(eq + 1).trim() }
    })
    .filter((item): item is { label: string; value: string } => !!item?.value && !!item?.label)
  return parsed.length ? parsed : undefined
}

const CONDITION_FIELD_STORAGE_KEY = 'approval.conditionFields'
/** 「添加条件字段」下拉占位项的 value，onChange 时拦截并回退表单值 */
const ADD_FIELD_VALUE = '__pd_add_field__'
/** 添加字段弹窗「来源业务」下拉中「自定义（手动输入）」的占位 value */
const ADD_FIELD_CUSTOM_SOURCE = '__custom__'

/** 字段 key 必须是合法 UEL 变量名：字母/下划线开头，仅含字母/数字/下划线 */
const FIELD_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

function loadCustomConditionFields(): CustomConditionField[] {
  try {
    const raw = localStorage.getItem(CONDITION_FIELD_STORAGE_KEY)
    if (!raw) return []
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.filter(
      (item): item is CustomConditionField =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as CustomConditionField).name === 'string' &&
        typeof (item as CustomConditionField).key === 'string' &&
        (item as CustomConditionField).key !== '',
    )
  } catch {
    return []
  }
}

function saveCustomConditionFields(fields: CustomConditionField[]) {
  try {
    localStorage.setItem(CONDITION_FIELD_STORAGE_KEY, JSON.stringify(fields))
  } catch {
    // 存储失败（隐私模式/配额）不影响功能，仅自定义项不持久化
  }
}

interface NodeConfigDrawerProps {
  open: boolean
  node: DesignNode | null
  onClose: () => void
  onSubmit: (node: DesignNode) => void
}

export function NodeConfigDrawer({ open, node, onClose, onSubmit }: NodeConfigDrawerProps) {
  const [form] = CompanyForm.useForm()
  // 表单值同步完成标记：先回填再挂载字段。审批区块按 assigneeType 条件渲染（多分支字段名互斥），
  // 若字段先于回填挂载，会先渲染默认分支，回填后再切换分支，条件区块短暂闪烁且可能读到空值。
  // 注意：区块内字段不带 preserve=false——StrictMode 开发态每个挂载都会 setup→cleanup→setup，
  // preserve=false 字段在 cleanup 阶段会被 rc-field-form 从 store 删除，导致回显丢失（multi 节点
  // 曾因此回显成「或签 + 空审批人」）；互斥清理由打开时全键显式覆盖 + 提交时按类型全清保障。
  const [synced, setSynced] = useState(false)
  // 条件字段自定义选项（localStorage 持久化，仅本机生效）
  const [customFields, setCustomFields] = useState<CustomConditionField[]>(() => loadCustomConditionFields())
  const [addFieldOpen, setAddFieldOpen] = useState(false)
  const [addFieldForm] = CompanyForm.useForm()
  // 添加字段弹窗：来源业务（菜单）列表——主服务已注册业务类型，fields 为该业务表单字段（key 对齐 formData）
  const [businessTypes, setBusinessTypes] = useState<BusinessTypeOption[]>([])
  const [bizLoading, setBizLoading] = useState(false)
  const bizLoadedRef = useRef(false)
  // 添加字段弹窗当前选中的来源业务：联动「表单字段」下拉与手动输入框的禁用态
  const addSource = CompanyForm.useWatch('source', addFieldForm)
  // 条件字段上一个有效值：点击「添加条件字段」占位项时用它回退，避免占位值落入表单
  const prevFieldRef = useRef<string | undefined>(undefined)
  const { token } = theme.useToken()
  const { users, loading: userLoading } = useSysUsers()
  const userOptions: SysUserOption[] = useMemo(() => toUserOptions(users), [users])
  const { roles, loading: roleLoading } = useSysRoles()
  const roleOptions = useMemo(
    () => roles.map((role) => ({ label: `${role.roleName}（${role.roleCode}）`, value: role.roleCode })),
    [roles],
  )
  const userNameById = useMemo(
    () => new Map(users.map((user) => [user.id, user.realName || user.nickname || user.username])),
    [users],
  )

  /** 打开添加字段弹窗时懒加载来源业务（每组件实例只拉一次，失败允许重试） */
  const loadBusinessTypes = useCallback(() => {
    if (bizLoadedRef.current) return
    bizLoadedRef.current = true
    setBizLoading(true)
    fetchRegisteredBusinessTypes()
      .then((res) => {
        if (res.code === 200 && res.data) {
          setBusinessTypes(res.data)
        } else {
          bizLoadedRef.current = false
          CompanyMessage.error(res.message || '加载来源业务失败，请重试')
        }
      })
      .catch(() => {
        bizLoadedRef.current = false
        CompanyMessage.error('加载来源业务失败，请重试')
      })
      .finally(() => setBizLoading(false))
  }, [])

  /** 来源业务下拉项：已注册业务（菜单）+ 自定义兜底 */
  const sourceOptions = useMemo(
    () => [
      ...businessTypes.map((type) => ({ label: type.label, value: type.value })),
      { label: '自定义（手动输入）', value: ADD_FIELD_CUSTOM_SOURCE },
    ],
    [businessTypes],
  )

  /** 业务 value → 表单字段清单 */
  const bizFieldMap = useMemo(
    () => new Map<string, BusinessTitleField[]>(businessTypes.map((type) => [type.value, type.fields ?? []])),
    [businessTypes],
  )

  /** 条件字段下拉项：预置 + 本机自定义（排除与预置重复的 key），末尾固定「添加条件字段」入口 */
  const fieldOptions = useMemo(() => {
    const presetValues = new Set(CONDITION_FIELD_PRESETS.map((option) => option.value))
    const customOptions = customFields
      .filter((field) => !presetValues.has(field.key))
      .map((field) => ({
        label: (
          <span style={{ display: 'inline-flex', alignItems: 'center', width: '100%', minWidth: 0 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {`${field.name}（${field.key}）`}
            </span>
            <DeleteOutlined
              title="删除该自定义字段"
              onClick={(e) => {
                e.stopPropagation()
                const next = customFields.filter((item) => item.key !== field.key)
                setCustomFields(next)
                saveCustomConditionFields(next)
                if (form.getFieldValue('field') === field.key) form.setFieldValue('field', undefined)
                CompanyMessage.success('已删除该条件字段')
              }}
              style={{ marginLeft: 'auto', flexShrink: 0, paddingLeft: 4, color: token.colorTextQuaternary }}
            />
          </span>
        ),
        value: field.key,
      }))
    return [
      ...CONDITION_FIELD_PRESETS.map((option) => ({ label: option.label, value: option.value })),
      ...customOptions,
      {
        label: (
          <span style={{ color: token.colorPrimary }}>
            <PlusOutlined style={{ marginRight: 4 }} />
            添加条件字段
          </span>
        ),
        value: ADD_FIELD_VALUE,
      },
    ]
  }, [customFields, token, form])

  /** 条件字段变更：拦截「添加条件字段」占位项——先回退上一个有效值，再弹添加窗（懒加载来源业务）；
   *  切换字段时清空各分支旧比较值（旧值按原字段语义填写，换字段后语义失效且枚举下拉不认） */
  const handleFieldChange = (value: string) => {
    if (value === ADD_FIELD_VALUE) {
      form.setFieldValue('field', prevFieldRef.current)
      addFieldForm.resetFields()
      loadBusinessTypes()
      setAddFieldOpen(true)
      return
    }
    const branches = form.getFieldValue('branches') as { op: ConditionOp | null; value: unknown }[] | undefined
    if (Array.isArray(branches)) {
      form.setFieldValue('branches', branches.map((branch) => ({ ...branch, value: undefined })))
    }
    prevFieldRef.current = value
  }

  /** 添加字段弹窗：切换来源业务时清空已选字段与带出值 */
  const handleAddSourceChange = () => {
    addFieldForm.setFieldsValue({ fieldKey: undefined, name: undefined, key: undefined })
  }

  /** 添加字段弹窗：选中业务表单字段后自动带出显示名称与字段 key（枚举候选值确认时按 key 从 bizFieldMap 回查，不经表单） */
  const handleBizFieldPick = (key: string) => {
    const fields = (typeof addSource === 'string' ? bizFieldMap.get(addSource) : undefined) ?? []
    const picked = fields.find((field) => field.key === key)
    if (picked) addFieldForm.setFieldsValue({ name: picked.label, key: picked.key })
  }

  /** 确认添加：业务模式 key 由下拉带出（含枚举候选值）、自定义模式校验 UEL 变量名；统一校验唯一性后入库并选中 */
  const handleAddFieldOk = () => {
    addFieldForm
      .validateFields()
      .then((raw) => {
        const values = raw as { source?: string; fieldKey?: string; name?: string; key?: string; options?: string }
        const isCustom = !values.source || values.source === ADD_FIELD_CUSTOM_SOURCE
        const name = (values.name ?? '').trim()
        const key = (values.key ?? '').trim()
        if (!name || !key) {
          addFieldForm.setFields([
            { name: 'key', errors: [isCustom ? '请输入字段 key' : '字段数据缺失，请重新选择表单字段'] },
          ])
          return
        }
        if (isCustom && !FIELD_KEY_PATTERN.test(key)) {
          addFieldForm.setFields([{ name: 'key', errors: ['仅限字母/数字/下划线，且字母或下划线开头'] }])
          return
        }
        const presetValues = new Set(CONDITION_FIELD_PRESETS.map((option) => option.value))
        if (presetValues.has(key) || customFields.some((field) => field.key === key)) {
          addFieldForm.setFields([{ name: 'key', errors: ['该字段 key 已存在'] }])
          return
        }
        // 枚举候选值不经表单（validateFields 只返回已注册字段），业务模式按 key 回查来源业务的字段登记
        const bizPick = isCustom
          ? undefined
          : (bizFieldMap.get(values.source ?? '') ?? []).find((field) => field.key === key)
        const next = [...customFields, { name, key, options: bizPick?.options?.trim() || undefined }]
        setCustomFields(next)
        saveCustomConditionFields(next)
        form.setFieldValue('field', key)
        prevFieldRef.current = key
        setAddFieldOpen(false)
        CompanyMessage.success('已添加并选中该条件字段')
      })
      .catch(() => {})
  }

  useEffect(() => {
    if (!open || !node) {
      setSynced(false)
      return
    }
    form.setFieldsValue({
      name: node.name,
      assigneeType: node.assigneeType ?? 'member',
      mode: node.mode ?? 'any',
      assigneeIds: node.assigneeIds ?? [],
      roleCode: node.roleCode,
      approvers:
        node.assigneeType === 'multi'
          ? node.approvers?.length
            ? node.approvers.map((ref) => ({
                source: ref.source,
                roleCode: ref.roleCode,
                assigneeIds: ref.assigneeIds,
              }))
            : [{}]
          : [],
      leaderLevel: node.leaderLevel ?? 1,
      fallback: node.fallback ?? 'escalate',
      fallbackUserIds: node.fallbackUserIds ?? [],
      timeoutHours: node.timeoutHours ?? undefined,
      ccIds: node.ccIds ?? [],
      field: node.type === 'condition' ? (node.field ?? 'amount') : undefined,
      branches: (node.branches ?? []).map((branch) => ({
        name: branch.name,
        op: branch.op ?? undefined,
        value: branch.value ?? undefined,
      })),
    })
    prevFieldRef.current = node.type === 'condition' ? (node.field ?? undefined) : undefined
    setSynced(true)
  }, [open, node, form])

  const handleSubmit = () => {
    form
      .validateFields()
      .then((rawValues) => {
        const values = rawValues as DrawerValues
        if (!node) return
        const next: DesignNode = { ...node, name: (values.name ?? '').trim() }
        if (next.type === 'approve') {
          next.assigneeType = values.assigneeType
          next.timeoutHours = values.timeoutHours && values.timeoutHours > 0 ? values.timeoutHours : null
          // 互斥字段先全清，再按类型填充，避免切换类型残留旧配置
          next.assigneeIds = undefined
          next.assigneeNames = undefined
          next.roleCode = undefined
          next.leaderLevel = undefined
          next.fallback = undefined
          next.fallbackUserIds = undefined
          next.fallbackUserNames = undefined
          next.approvers = undefined
          if (values.assigneeType === 'role') {
            next.mode = undefined
            next.roleCode = (values.roleCode ?? '').trim()
          } else if (values.assigneeType === 'dept_leader') {
            // 直属主管：单人节点无会签语义，固定或签
            next.mode = undefined
            next.leaderLevel = 1
            next.fallback = values.fallback ?? 'escalate'
            const fbIds: number[] = values.fallback === 'transfer' ? values.fallbackUserIds ?? [] : []
            next.fallbackUserIds = fbIds.length ? fbIds : undefined
            next.fallbackUserNames = fbIds.length
              ? fbIds.map((id) => userNameById.get(id) ?? String(id))
              : undefined
          } else if (values.assigneeType === 'leader_chain') {
            next.mode = values.mode ?? 'any'
            next.leaderLevel = values.leaderLevel && values.leaderLevel >= 1 ? values.leaderLevel : 1
            next.fallback = values.fallback ?? 'escalate'
            const fbIds: number[] = values.fallback === 'transfer' ? values.fallbackUserIds ?? [] : []
            next.fallbackUserIds = fbIds.length ? fbIds : undefined
            next.fallbackUserNames = fbIds.length
              ? fbIds.map((id) => userNameById.get(id) ?? String(id))
              : undefined
          } else if (values.assigneeType === 'multi') {
            next.mode = values.mode ?? 'any'
            const refs: ApproverRef[] = []
            for (const row of values.approvers ?? []) {
              if (row.source === 'dept_leader') {
                refs.push({ source: 'dept_leader' })
              } else if (row.source === 'role') {
                const code = (row.roleCode ?? '').trim()
                if (code) refs.push({ source: 'role', roleCode: code })
              } else if (row.source === 'member') {
                const ids = row.assigneeIds ?? []
                if (ids.length) refs.push({ source: 'member', assigneeIds: ids })
              }
            }
            next.approvers = refs.length ? refs : undefined
          } else {
            const memberIds: number[] = values.assigneeIds ?? []
            next.mode = values.mode
            next.assigneeIds = memberIds.length ? memberIds : undefined
            next.assigneeNames = memberIds.length
              ? memberIds.map((id) => userNameById.get(id) ?? String(id))
              : undefined
          }
        } else if (next.type === 'cc') {
          const ccIds: number[] = values.ccIds ?? []
          next.ccIds = ccIds.length ? ccIds : undefined
          next.ccNames = ccIds.length ? ccIds.map((id) => userNameById.get(id) ?? String(id)) : undefined
        } else if (next.type === 'condition') {
          const raw = values.branches ?? []
          // 条件字段挂在节点级（全部分支共用），分支内只存 op/value；最后一支为默认流
          next.field = (values.field ?? 'amount').trim() || 'amount'
          next.branches = raw.map((branch, index) => {
            const existing = node.branches?.[index]
            const isLast = index === raw.length - 1
            const op = isLast ? null : ((branch.op ?? null) as ConditionOp | null)
            return {
              id: existing?.id ?? genNodeId(),
              name: (branch.name ?? '').trim(),
              priority: index + 1,
              op,
              value: isLast ? null : normalizeBranchValue(op, branch.value),
              nodes: existing?.nodes ?? [],
            }
          })
        }
        onSubmit(next)
      })
      .catch(() => undefined)
  }

  const type = node?.type ?? 'approve'

  return (
    <DrawerFormTemplate
      open={open}
      onClose={onClose}
      title={`编辑${TYPE_TITLE[type] ?? '节点'}`}
      width={480}
      onSubmit={handleSubmit}
      destroyOnHidden
    >
      <div className="pd-config-form">
        {synced && (
        <CompanyForm form={form} layout="vertical">
        <CompanyForm.Item name="name" label="节点名称" rules={[{ required: true, message: '请输入节点名称' }]}>
          <CompanyInput placeholder="请输入节点名称" />
        </CompanyForm.Item>

        {type === 'approve' && (
          <>
            <CompanyForm.Item name="assigneeType" label="审批人类型">
              <CompanyRadio.Group
                options={[
                  { label: '指定成员', value: 'member' },
                  { label: '指定角色', value: 'role' },
                  { label: '直属主管', value: 'dept_leader' },
                  { label: '连续多级主管', value: 'leader_chain' },
                  { label: '多来源会审/或签', value: 'multi' },
                ]}
              />
            </CompanyForm.Item>
            <CompanyForm.Item noStyle shouldUpdate={(prev, cur) => prev.assigneeType !== cur.assigneeType}>
              {({ getFieldValue }) => {
                const assigneeType = getFieldValue('assigneeType')
                if (assigneeType === 'role') {
                  return (
                    <CompanyForm.Item
                      name="roleCode"
                      label="角色编码"
                     
                      rules={[{ required: true, message: '请输入角色编码，如 ROLE_ADMIN' }]}
                    >
                      <CompanyInput placeholder="请输入角色编码，如 ROLE_ADMIN" />
                    </CompanyForm.Item>
                  )
                }
                if (assigneeType === 'dept_leader') {
                  return (
                    <div className="pd-drawer-tip">
                      发起人直属部门的负责人为审批人；负责人为空或与发起人相同时自动跳到上一级
                    </div>
                  )
                }
                if (assigneeType === 'leader_chain') {
                  return (
                    <>
                      <CompanyForm.Item
                        name="leaderLevel"
                        label="主管级别"
                       
                        rules={[{ required: true, message: '请填写主管级别' }]}
                        extra="1=直属主管，2=上上级……沿部门链向上取第 N 级负责人（负责人为空或与发起人相同的层级自动跳过）"
                      >
                        <CompanyInputNumber min={1} max={20} precision={0} step={1} style={{ width: '100%' }} />
                      </CompanyForm.Item>
                      <CompanyForm.Item name="mode" label="审批方式">
                        <CompanyRadio.Group
                          options={[
                            { label: '或签（一人通过即过）', value: 'any' },
                            { label: '会签（各级主管全部通过才过）', value: 'all' },
                          ]}
                        />
                      </CompanyForm.Item>
                    </>
                  )
                }
                if (assigneeType === 'multi') {
                  return (
                    <>
                      <CompanyForm.Item name="mode" label="审批方式" initialValue="any">
                        <CompanyRadio.Group
                          options={[
                            { label: '或签（任一人通过即过）', value: 'any' },
                            { label: '会审（全部通过才过）', value: 'all' },
                          ]}
                        />
                      </CompanyForm.Item>
                      <CompanyForm.Item label="审批人来源" required>
                        <CompanyForm.List name="approvers">
                          {(fields, { add, remove }) => (
                            <div className="pd-approver-list">
                              {fields.map((field) => (
                                <div className="pd-approver-row" key={field.key}>
                                  <CompanyForm.Item
                                    name={[field.name, 'source']}
                                    className="pd-approver-row-source"
                                    rules={[{ required: true, message: '请选择来源' }]}
                                  >
                                    <CompanySelect options={APPROVER_SOURCE_OPTIONS} placeholder="来源" />
                                  </CompanyForm.Item>
                                  <CompanyForm.Item
                                    noStyle
                                    shouldUpdate={(prev, cur) =>
                                      prev.approvers?.[field.name]?.source !== cur.approvers?.[field.name]?.source
                                    }
                                  >
                                    {({ getFieldValue }) => {
                                      const source = getFieldValue(['approvers', field.name, 'source']) as
                                        | ApproverSource
                                        | undefined
                                      if (source === 'role') {
                                        return (
                                          <CompanyForm.Item
                                            name={[field.name, 'roleCode']}
                                            className="pd-approver-row-value"
                                            rules={[{ required: true, message: '请选择角色' }]}
                                          >
                                            <CompanySelect
                                              showSearch
                                              optionFilterProp="label"
                                              options={roleOptions}
                                              loading={roleLoading}
                                              placeholder="请选择角色"
                                            />
                                          </CompanyForm.Item>
                                        )
                                      }
                                      if (source === 'member') {
                                        return (
                                          <CompanyForm.Item
                                            name={[field.name, 'assigneeIds']}
                                            className="pd-approver-row-value"
                                            rules={[{ required: true, message: '请选择成员' }]}
                                          >
                                            <CompanySelect
                                              mode="multiple"
                                              showSearch
                                              optionFilterProp="label"
                                              options={userOptions}
                                              loading={userLoading}
                                              placeholder="请选择成员"
                                            />
                                          </CompanyForm.Item>
                                        )
                                      }
                                      return (
                                        <div className="pd-approver-row-value pd-approver-row-hint">
                                          取发起人直属部门的负责人
                                        </div>
                                      )
                                    }}
                                  </CompanyForm.Item>
                                  <CompanyButton
                                    type="text"
                                    className="pd-approver-row-del"
                                    disabled={fields.length <= 1}
                                    onClick={() => remove(field.name)}
                                  >
                                    <DeleteOutlined />
                                  </CompanyButton>
                                </div>
                              ))}
                              <CompanyButton block className="pd-approver-add" onClick={() => add()}>
                                添加审批人来源
                              </CompanyButton>
                            </div>
                          )}
                        </CompanyForm.List>
                      </CompanyForm.Item>
                    </>
                  )
                }
                return (
                  <>
                    <CompanyForm.Item name="mode" label="审批方式">
                      <CompanyRadio.Group
                        options={[
                          { label: '或签（一人通过即过）', value: 'any' },
                          { label: '会签（全部通过才过）', value: 'all' },
                        ]}
                      />
                    </CompanyForm.Item>
                    <CompanyForm.Item
                      name="assigneeIds"
                      label="审批人"
                     
                      rules={[{ required: true, message: '请选择审批人' }]}
                    >
                      <CompanySelect
                        mode="multiple"
                        showSearch
                        optionFilterProp="label"
                        options={userOptions}
                        loading={userLoading}
                        placeholder="请选择审批人"
                      />
                    </CompanyForm.Item>
                  </>
                )
              }}
            </CompanyForm.Item>
            <CompanyForm.Item noStyle shouldUpdate={(prev, cur) =>
              prev.assigneeType !== cur.assigneeType || prev.fallback !== cur.fallback}>
              {({ getFieldValue }) => {
                const assigneeType = getFieldValue('assigneeType')
                if (assigneeType !== 'dept_leader' && assigneeType !== 'leader_chain') return null
                  return (
                    <>
                      <CompanyForm.Item
                        name="fallback"
                        label="找不到负责人时"
                       
                        extra="沿部门链向上找不到足够负责人时：发起失败需先配置负责人；转交由指定成员审批；自动通过则跳过本节点"
                      >
                        <CompanyRadio.Group
                          options={[
                            { label: '发起失败', value: 'escalate' },
                            { label: '转交指定成员', value: 'transfer' },
                            { label: '自动通过', value: 'pass' },
                          ]}
                        />
                      </CompanyForm.Item>
                      <CompanyForm.Item noStyle shouldUpdate={(prev, cur) => prev.fallback !== cur.fallback}>
                        {({ getFieldValue }) =>
                          getFieldValue('fallback') === 'transfer' ? (
                            <CompanyForm.Item
                              name="fallbackUserIds"
                              label="转交人"
                             
                              rules={[{ required: true, message: '请选择转交人' }]}
                            >
                              <CompanySelect
                                mode="multiple"
                                showSearch
                                optionFilterProp="label"
                                options={userOptions}
                                loading={userLoading}
                                placeholder="请选择转交人"
                              />
                            </CompanyForm.Item>
                          ) : null
                        }
                      </CompanyForm.Item>
                    </>
                  )
                }}
            </CompanyForm.Item>
            <CompanyForm.Item
              name="timeoutHours"
              label="超时时限（小时）"
              extra="停留达到时限的 50% 计入「即将超时」，达到时限计入「超时预警」；不填则不参与超时统计"
            >
              <CompanyInputNumber min={0.5} precision={1} step={1} style={{ width: '100%' }} placeholder="不填则不参与超时统计" />
            </CompanyForm.Item>
          </>
        )}

        {type === 'cc' && (
          <CompanyForm.Item name="ccIds" label="抄送人">
            <CompanySelect
              mode="multiple"
              showSearch
              optionFilterProp="label"
              options={userOptions}
              loading={userLoading}
              placeholder="请选择抄送人"
            />
          </CompanyForm.Item>
        )}

        {type === 'condition' && (
          <>
            <CompanyForm.Item
              name="field"
              label="条件字段"
              required
              extra="整个条件节点共用一个条件字段（发起表单的字段 key），各分支按不同取值走向不同分支；下拉底部「添加条件字段」可维护常用字段（仅本机生效）"
              rules={[{ required: true, message: '请选择条件字段' }]}
            >
              <CompanySelect
                showSearch
                // label 是 ReactNode（含删除按钮），搜索文本用 value（即字段 key）
                optionFilterProp="value"
                options={fieldOptions}
                onChange={handleFieldChange}
              />
            </CompanyForm.Item>
            <CompanyForm.List name="branches">
              {(fields) => (
                <>
                  {fields.map((field, index) => {
                    const isLast = index === fields.length - 1
                    return (
                      <div className="pd-branch-editor" key={field.key}>
                        <div className="pd-branch-editor-head">
                          <CompanyTag>{`优先级${index + 1}`}</CompanyTag>
                          {isLast && <CompanyTag color="default">默认分支</CompanyTag>}
                        </div>
                        <CompanyForm.Item
                          name={[field.name, 'name']}
                          label="分支名称"
                          rules={[{ required: true, message: '请输入分支名称' }]}
                        >
                          <CompanyInput placeholder="请输入分支名称" />
                        </CompanyForm.Item>
                        {!isLast && (
                          <CompanyForm.Item label="分支条件" required className="pd-branch-cond-item">
                            <div className="pd-branch-cond-row">
                              <CompanyForm.Item
                                name={[field.name, 'op']}
                                noStyle
                                rules={[{ required: true, message: '请选择比较符' }]}
                              >
                                <CompanySelect
                                  options={OP_OPTIONS}
                                  placeholder="比较符"
                                  style={{ width: 104, flex: 'none' }}
                                  onChange={() => form.setFieldValue(['branches', field.name, 'value'], undefined)}
                                />
                              </CompanyForm.Item>
                              <CompanyForm.Item
                                noStyle
                                shouldUpdate={(prev, cur) => {
                                  const path = ['branches', field.name, 'op']
                                  return prev.field !== cur.field
                                    || prev.getFieldValue(path) !== cur.getFieldValue(path)
                                }}
                              >
                                {({ getFieldValue }) => {
                                  const isNumericField = (getFieldValue('field') ?? 'amount') === 'amount'
                                  const isMulti = getFieldValue(['branches', field.name, 'op']) === 'in'
                                  // 枚举型字段：候选值优先取添加字段时登记的 options（后端下发），无则走前端兜底字典
                                  const enumOptions =
                                    parseFieldOptions(
                                      customFields.find((item) => item.key === (getFieldValue('field') ?? ''))?.options,
                                    ) ?? CONDITION_FIELD_ENUMS[getFieldValue('field') ?? '']
                                  if (isMulti) {
                                    // 属于：一个分支归组多个同类取值（如「专业公司」分支匹配多个身份标签），生成 or 链
                                    return (
                                      <CompanyForm.Item
                                        name={[field.name, 'value']}
                                        noStyle
                                        rules={[{ required: true, message: enumOptions ? '请至少选择一个值' : '请至少输入一个值' }]}
                                      >
                                        {enumOptions ? (
                                          <CompanySelect
                                            mode="multiple"
                                            options={enumOptions}
                                            showSearch
                                            optionFilterProp="label"
                                            placeholder="请选择值（可多选）"
                                            style={{ width: '100%' }}
                                          />
                                        ) : (
                                          <CompanySelect
                                            mode="tags"
                                            open={false}
                                            tokenSeparators={[',']}
                                            placeholder="输入值后回车，可逗号分隔批量添加"
                                            style={{ width: '100%' }}
                                          />
                                        )}
                                      </CompanyForm.Item>
                                    )
                                  }
                                  return (
                                    <CompanyForm.Item
                                      name={[field.name, 'value']}
                                      noStyle
                                      rules={[{ required: true, message: isNumericField ? '请输入数值' : enumOptions ? '请选择比较值' : '请输入比较值' }]}
                                    >
                                      {isNumericField ? (
                                        <CompanyInputNumber min={0} precision={2} style={{ width: '100%' }} placeholder="数值，如 1000" />
                                      ) : enumOptions ? (
                                        <CompanySelect
                                          options={enumOptions}
                                          showSearch
                                          optionFilterProp="label"
                                          placeholder="请选择比较值"
                                          style={{ width: '100%' }}
                                        />
                                      ) : (
                                        <CompanyInput placeholder="比较值，如 研发部" />
                                      )}
                                    </CompanyForm.Item>
                                  )
                                }}
                              </CompanyForm.Item>
                            </div>
                            <div className="pd-branch-cond-hint">
                              一个分支仅一个条件（比较符 + 比较值）；比较符选「属于（多值）」时可归组多个同类取值，条件字段由上方统一指定
                            </div>
                          </CompanyForm.Item>
                        )}
                        <div className="pd-branch-editor-tip">分支内节点请在画布上添加</div>
                      </div>
                    )
                  })}
                </>
              )}
            </CompanyForm.List>
            <CompanyModal
              title="添加条件字段"
              open={addFieldOpen}
              onOk={handleAddFieldOk}
              onCancel={() => setAddFieldOpen(false)}
              okText="添加"
              destroyOnHidden
            >
              <CompanyForm form={addFieldForm} layout="vertical">
                <CompanyForm.Item
                  name="source"
                  label="来源业务"
                  extra="选择业务（菜单）后可直接挑选其表单字段并自动带出字段 key；没有对应业务时选「自定义」手动输入"
                  rules={[{ required: true, message: '请选择来源业务' }]}
                >
                  <CompanySelect
                    options={sourceOptions}
                    loading={bizLoading}
                    showSearch
                    optionFilterProp="label"
                    placeholder="请选择来源业务"
                    onChange={handleAddSourceChange}
                  />
                </CompanyForm.Item>
                {addSource && addSource !== ADD_FIELD_CUSTOM_SOURCE && (
                  <CompanyForm.Item
                    name="fieldKey"
                    label="表单字段"
                    rules={[{ required: true, message: '请选择表单字段' }]}
                  >
                    <CompanySelect
                      options={(bizFieldMap.get(addSource) ?? []).map((field) => ({
                        label: `${field.label}（${field.key}）`,
                        value: field.key,
                      }))}
                      showSearch
                      optionFilterProp="label"
                      placeholder="请选择表单字段"
                      onChange={handleBizFieldPick}
                    />
                  </CompanyForm.Item>
                )}
                <CompanyForm.Item
                  name="name"
                  label="显示名称"
                  rules={[{ required: true, message: '请输入显示名称' }, { max: 20, message: '显示名称不超过 20 字' }]}
                >
                  <CompanyInput
                    disabled={!!addSource && addSource !== ADD_FIELD_CUSTOM_SOURCE}
                    placeholder="如 发起单位"
                  />
                </CompanyForm.Item>
                <CompanyForm.Item
                  name="key"
                  label="字段 key"
                  extra={
                    !!addSource && addSource !== ADD_FIELD_CUSTOM_SOURCE
                      ? '由所选表单字段自动带出'
                      : '须与发起表单字段 key 一致；仅限字母/数字/下划线，字母或下划线开头'
                  }
                  rules={[
                    { required: true, message: '请输入字段 key' },
                    // UEL 变量名合法性仅在自定义手输模式校验；业务字段 key 由后端配置（如域申请为中文字段名），
                    // JUEL 按 Java 标识符解析、中文同样合法，不拦
                    ...(!addSource || addSource === ADD_FIELD_CUSTOM_SOURCE
                      ? [{ pattern: FIELD_KEY_PATTERN, message: '仅限字母/数字/下划线，且字母或下划线开头' }]
                      : []),
                  ]}
                >
                  <CompanyInput
                    disabled={!!addSource && addSource !== ADD_FIELD_CUSTOM_SOURCE}
                    placeholder="如 companyName"
                  />
                </CompanyForm.Item>
              </CompanyForm>
            </CompanyModal>
          </>
        )}

        {(type === 'start' || type === 'end') && (
          <div className="pd-drawer-tip">该节点为流程骨架节点，仅需维护名称</div>
        )}
        </CompanyForm>
        )}
      </div>
    </DrawerFormTemplate>
  )
}
