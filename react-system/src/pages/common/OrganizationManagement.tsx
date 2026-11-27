import { useCallback, useEffect, useMemo, useState } from 'react'
// eslint-disable-next-line no-restricted-imports -- Form / Space / theme.useToken 均为 company-ui 白名单用法
import { Form, Space, theme } from 'antd'
import {
  ActionCell,
  CompanyButton,
  CompanyInput,
  CompanyInputNumber,
  CompanyMessage,
  CompanyModal,
  CompanyRadio,
  CompanySelect,
  CompanyTag,
  CompanyTreeSelect,
  DrawerFormTemplate,
  SmartListTemplate,
  type ColumnField,
  type FieldDefinition,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { useMenuTitle } from '@/hooks'
import { ORG_LEVEL_TAG, buildOrgNodeIndex, resolveOrgLevel } from '@/utils/orgTree'

/** 节点类型：公司 / 部门 */
type NodeType = 'COMPANY' | 'DEPARTMENT'

/** 公司身份标签（仅公司节点有值，部门为 null） */
const ORG_LEVEL_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '总部', value: 'GROUP' },
  { label: '专业公司', value: 'PRO' },
  { label: '省公司', value: 'PROVINCE' },
  { label: '分子公司', value: 'SUB' },
]

interface OrgRecord {
  id: number
  parentId: number
  ancestors: string
  deptName: string
  deptCode: string
  nodeType?: string
  orgLevel?: string | null
  sortOrder: number
  leaderUserId: number | null
  status: number
  userCount?: number
  children?: OrgRecord[]
}

interface OrgFormValues {
  nodeType: NodeType
  parentId?: number
  deptName: string
  deptCode: string
  orgLevel?: string
  leaderUserId?: number
  sortOrder: number
  status: number
}

interface RoleItem {
  id: number
  roleName: string
  roleCode: string
}

/** 部门挂角色记录（sys_grant，V2.1 §4.3） */
interface GrantRoleItem {
  id: number
  roleId: number
  roleName: string
  enabled: boolean
  remark: string
}

interface UserBrief {
  id: number
  username: string
  nickname: string
}

type ParentTreeNode = {
  title: string
  value: number
  disabled: boolean
  children?: ParentTreeNode[]
}

/** 编辑时收集自身及全部子孙 id（禁止选择自身子树作为上级） */
function collectSubtreeIds(list: OrgRecord[], rootId: number, acc: number[] = []): number[] {
  list.forEach((n) => {
    if (n.id === rootId) {
      const walk = (node: OrgRecord) => {
        acc.push(node.id)
        node.children?.forEach(walk)
      }
      walk(n)
    } else if (n.children && n.children.length > 0) {
      collectSubtreeIds(n.children, rootId, acc)
    }
  })
  return acc
}

/**
 * 上级节点 TreeSelect 数据：
 * - COMPANY 模式：顶级组织 + 仅公司节点（公司只能挂公司）
 * - DEPARTMENT 模式：全部节点可选，但顶级组织禁选（部门必须挂在公司或部门下）
 */
function buildParentTreeData(
  list: OrgRecord[],
  mode: NodeType,
  disabledIds: number[],
): ParentTreeNode[] {
  const loop = (nodes: OrgRecord[]): ParentTreeNode[] =>
    nodes
      .filter((n) => (mode === 'COMPANY' ? n.nodeType === 'COMPANY' : true))
      .map((n) => ({
        title: n.nodeType === 'COMPANY' ? `${n.deptName}（公司）` : n.deptName,
        value: n.id,
        disabled: disabledIds.includes(n.id),
        children: n.children && n.children.length > 0 ? loop(n.children) : undefined,
      }))
  return [{ title: '顶级组织', value: 0, disabled: mode === 'DEPARTMENT', children: loop(list) }]
}

// fields = 列 + 筛选的并集定义：列以 fields 中的 key 为准（columnFields 仅控制可见性/宽度），
// hideInFilter: true 的字段只作为表格列、不进筛选区
const fields: FieldDefinition[] = [
  { key: 'deptName', label: '节点名称', type: 'input', width: 200 },
  { key: 'deptCode', label: '节点编码', type: 'input', width: 150 },
  {
    key: 'nodeType',
    label: '类型',
    type: 'select',
    width: 100,
    options: [
      { label: '公司', value: 'COMPANY' },
      { label: '部门', value: 'DEPARTMENT' },
    ],
  },
  { key: 'orgLevel', label: '身份标签', hideInFilter: true, width: 100 },
  { key: 'leaderName', label: '负责人', hideInFilter: true, width: 140 },
  { key: 'sortOrder', label: '排序', hideInFilter: true, width: 70 },
  { key: 'status', label: '状态', type: 'select', width: 100, options: [
    { label: '全部', value: '' },
    { label: '启用', value: 1 },
    { label: '停用', value: 0 },
  ]},
  { key: 'userCount', label: '用户数', hideInFilter: true, width: 90 },
  { key: 'action', label: '操作', width: 260, fixed: 'right' },
]

const defaultColumnFields: ColumnField[] = [
  { key: 'deptName', label: '节点名称', visible: true, width: 220 },
  { key: 'nodeType', label: '类型', visible: true, width: 80 },
  { key: 'orgLevel', label: '身份标签', visible: true, width: 100 },
  { key: 'deptCode', label: '节点编码', visible: true, width: 150 },
  { key: 'leaderName', label: '负责人', visible: true, width: 140 },
  { key: 'sortOrder', label: '排序', visible: true, width: 70 },
  { key: 'status', label: '状态', visible: true, width: 90 },
  { key: 'userCount', label: '用户数', visible: true, width: 90 },
]

const STORAGE_KEY = 'organization-management-column-settings'

export function OrganizationManagement() {
  const menuTitle = useMenuTitle()
  const { token } = theme.useToken()

  const [loading, setLoading] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const [treeData, setTreeData] = useState<OrgRecord[]>([])
  const [drawerVisible, setDrawerVisible] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form] = Form.useForm<OrgFormValues>()

  const [leaderOptions, setLeaderOptions] = useState<Array<{ label: string; value: number }>>([])
  const [roleList, setRoleList] = useState<RoleItem[]>([])

  // 部门挂角色（sys_grant 泛化授权）
  const [grantVisible, setGrantVisible] = useState(false)
  const [grantLoading, setGrantLoading] = useState(false)
  const [grantDept, setGrantDept] = useState<OrgRecord | null>(null)
  const [grantedRoles, setGrantedRoles] = useState<GrantRoleItem[]>([])
  const [grantRoleId, setGrantRoleId] = useState<number | undefined>(undefined)

  const [columnFields, setColumnFields] = useState<ColumnField[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch { /* ignore */ }
    return defaultColumnFields
  })

  const nodeTypeWatch = Form.useWatch('nodeType', form)

  const leaderMap = useMemo(
    () => new Map(leaderOptions.map((o) => [o.value, o.label])),
    [leaderOptions],
  )

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(API_ENDPOINTS.SYS_DEPTS)
      const json = await res.json()
      if (json.code === 200) {
        setTreeData(json.data || [])
      }
    } catch {
      CompanyMessage.error('加载组织数据失败')
    } finally {
      setLoading(false)
      // 首次加载完成后再挂载模板：antd Table 的 defaultExpandAllRows 仅在首次渲染生效，
      // 提前挂载（空数据）会导致树默认收起
      setInitialized(true)
    }
  }, [])

  /** 加载角色列表（挂角色下拉） */
  const loadRoles = useCallback(async () => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_ROLES}/all`)
      const json = await res.json()
      if (json.code === 200) setRoleList(json.data || [])
    } catch { /* ignore */ }
  }, [])

  /** 加载用户列表（负责人下拉 + 表格负责人姓名映射） */
  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_USERS}?pageNum=1&pageSize=500`)
      const json = await res.json()
      if (json.code === 200) {
        const users: UserBrief[] = Array.isArray(json.data) ? json.data : json.data?.list ?? []
        setLeaderOptions(users.map((u) => ({ label: `${u.nickname}（${u.username}）`, value: u.id })))
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRoles()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadUsers()
  }, [])

  const openCreate = useCallback((mode: NodeType, parentId?: number) => {
    setEditingId(null)
    form.resetFields()
    form.setFieldsValue({
      nodeType: mode,
      parentId: mode === 'COMPANY' ? 0 : parentId,
      sortOrder: 0,
      status: 1,
    })
    setDrawerVisible(true)
  }, [form])

  const openEdit = useCallback((record: OrgRecord) => {
    setEditingId(record.id)
    form.setFieldsValue({
      nodeType: record.nodeType === 'COMPANY' ? 'COMPANY' : 'DEPARTMENT',
      parentId: record.parentId,
      deptName: record.deptName,
      deptCode: record.deptCode,
      orgLevel: record.orgLevel ?? undefined,
      leaderUserId: record.leaderUserId ?? undefined,
      sortOrder: record.sortOrder,
      status: record.status,
    })
    setDrawerVisible(true)
  }, [form])

  const handleSubmit = useCallback(async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)
      const payload: OrgFormValues = { ...values }
      // 部门节点不携带身份标签（后端亦强制置空）
      if (payload.nodeType !== 'COMPANY') payload.orgLevel = undefined
      const url = editingId === null
        ? API_ENDPOINTS.SYS_DEPTS
        : `${API_ENDPOINTS.SYS_DEPTS}/${editingId}`
      const method = editingId === null ? 'POST' : 'PUT'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success(editingId === null ? '新增成功' : '编辑成功')
        setDrawerVisible(false)
        fetchData()
      } else {
        CompanyMessage.error(json.message || '操作失败')
      }
    } catch {
      /* 校验失败 */
    } finally {
      setSubmitting(false)
    }
  }, [form, editingId, fetchData])

  const handleToggleStatus = useCallback(async (record: OrgRecord) => {
    const newStatus = record.status === 1 ? 0 : 1
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_DEPTS}/${record.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success(newStatus === 1 ? '已启用' : '已停用')
        fetchData()
      } else {
        CompanyMessage.error(json.message || '操作失败')
      }
    } catch {
      CompanyMessage.error('操作失败')
    }
  }, [fetchData])

  const handleDelete = useCallback(async (record: OrgRecord) => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_DEPTS}/${record.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success('删除成功')
        fetchData()
      } else {
        CompanyMessage.error(json.message || '删除失败')
      }
    } catch {
      CompanyMessage.error('删除失败')
    }
  }, [fetchData])

  // ---------- 挂角色（sys_grant 泛化授权，V2.1 §4.3） ----------

  const loadGrantedRoles = useCallback(async (deptId: number) => {
    setGrantLoading(true)
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_GRANTS}/DEPT/${deptId}/roles`)
      const json = await res.json()
      if (json.code === 200) {
        setGrantedRoles(json.data || [])
      } else {
        CompanyMessage.error(json.message || '加载角色失败')
      }
    } catch {
      CompanyMessage.error('加载角色失败')
    } finally {
      setGrantLoading(false)
    }
  }, [])

  const openGrantModal = useCallback((record: OrgRecord) => {
    setGrantDept(record)
    setGrantRoleId(undefined)
    setGrantedRoles([])
    setGrantVisible(true)
    loadGrantedRoles(record.id)
  }, [loadGrantedRoles])

  const handleGrantAdd = useCallback(async () => {
    if (!grantDept || !grantRoleId) return
    setGrantLoading(true)
    try {
      const res = await fetch(API_ENDPOINTS.SYS_GRANTS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          principalType: 'DEPT',
          principalId: grantDept.id,
          roleId: grantRoleId,
          enabled: 1,
        }),
      })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success('挂载成功，该部门用户权限已即时生效')
        setGrantRoleId(undefined)
        loadGrantedRoles(grantDept.id)
      } else {
        CompanyMessage.error(json.message || '挂载失败')
      }
    } catch {
      CompanyMessage.error('挂载失败，请稍后重试')
    } finally {
      setGrantLoading(false)
    }
  }, [grantDept, grantRoleId, loadGrantedRoles])

  const handleGrantRemove = useCallback(
    (id: number) => {
      CompanyModal.confirm({
        title: '移除挂载角色',
        content: '该部门下所有用户将失去此角色的权限，确认移除吗？',
        okText: '移除',
        okButtonProps: { danger: true },
        onOk: async () => {
          try {
            const res = await fetch(`${API_ENDPOINTS.SYS_GRANTS}/${id}`, { method: 'DELETE' })
            const json = await res.json()
            if (json.code === 200) {
              CompanyMessage.success('移除成功')
              if (grantDept) loadGrantedRoles(grantDept.id)
            } else {
              CompanyMessage.error(json.message || '移除失败')
            }
          } catch {
            CompanyMessage.error('移除失败，请稍后重试')
          }
        },
      })
    },
    [grantDept, loadGrantedRoles],
  )

  const handleColumnSettingsConfirm = useCallback((nextFields: ColumnField[]) => {
    setColumnFields(nextFields)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFields))
    } catch { /* ignore */ }
  }, [])

  const handleColumnSettingsReset = useCallback(() => {
    setColumnFields(defaultColumnFields)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultColumnFields))
    } catch { /* ignore */ }
  }, [])

  const toolbarActions = (
    <CompanyButton type="primary" onClick={() => openCreate('COMPANY', 0)}>
      新增组织
    </CompanyButton>
  )

  /** id → 节点扁平索引：部门行继承所属公司身份标签用 */
  const deptIndex = useMemo(() => buildOrgNodeIndex(treeData), [treeData])

  const bodyCell = useCallback(
    (column: Record<string, unknown>, record: Record<string, unknown>) => {
      const item = record as unknown as OrgRecord

      if (column.key === 'nodeType') {
        return <>{item.nodeType === 'COMPANY' ? '公司' : '部门'}</>
      }

      if (column.key === 'orgLevel') {
        // 公司只显示自身身份；部门（非公司节点）继承所属公司身份
        const level = resolveOrgLevel(deptIndex, item.id)
        if (!level) {
          return <span style={{ color: token.colorTextTertiary }}>--</span>
        }
        const tag = ORG_LEVEL_TAG[level]
        return tag ? <CompanyTag color={tag.color}>{tag.label}</CompanyTag> : level
      }

      if (column.key === 'leaderName') {
        const name = item.leaderUserId ? leaderMap.get(item.leaderUserId) : undefined
        return name ?? <span style={{ color: token.colorTextTertiary }}>--</span>
      }

      if (column.key === 'status') {
        return (
          <CompanyTag color={item.status === 1 ? 'success' : 'default'}>
            {item.status === 1 ? '启用' : '停用'}
          </CompanyTag>
        )
      }

      if (column.key === 'userCount') {
        return <>{item.userCount || 0} 人</>
      }

      if (column.key === 'action') {
        return (
          <ActionCell
            buttons={[
              { key: 'addChild', label: '新增下级', onClick: () => openCreate('DEPARTMENT', item.id) },
              { key: 'edit', label: '编辑', onClick: () => openEdit(item) },
              {
                key: 'toggle',
                label: item.status === 1 ? '停用' : '启用',
                onClick: () => handleToggleStatus(item),
              },
              {
                key: 'delete',
                label: '删除',
                confirm: true,
                confirmTitle: `确定删除「${item.deptName}」？`,
                onClick: () => handleDelete(item),
              },
              { key: 'grant', label: '分配角色', onClick: () => openGrantModal(item) },
            ]}
          />
        )
      }

      return null
    },
    [openCreate, openEdit, handleToggleStatus, handleDelete, openGrantModal, leaderMap, deptIndex, token],
  )

  /** 编辑时禁选自身子树，防止把节点挂到自己下面 */
  const disabledParentIds = useMemo(
    () => (editingId === null ? [] : collectSubtreeIds(treeData, editingId)),
    [treeData, editingId],
  )

  const parentMode: NodeType = nodeTypeWatch === 'COMPANY' ? 'COMPANY' : 'DEPARTMENT'

  return (
    <>
      {initialized && (
        <SmartListTemplate
          title={menuTitle || '组织管理'}
          fields={fields}
          dataSource={treeData as unknown as Record<string, unknown>[]}
          loading={loading}
          pagination={false}
          rowKey={(record) => String(record.id)}
          treeConfig={{ enabled: true, levelIndent: 24 }}
          defaultExpandAll
          columnFields={columnFields}
          defaultColumnFields={defaultColumnFields}
          onColumnSettingsChange={handleColumnSettingsConfirm}
          onColumnSettingsReset={handleColumnSettingsReset}
          onRefresh={fetchData}
          toolbarActions={toolbarActions}
          bodyCell={bodyCell}
        />
      )}

      <DrawerFormTemplate
        title={editingId === null ? '新增组织节点' : '编辑组织节点'}
        open={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        submitLoading={submitting}
        onSubmit={handleSubmit}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="nodeType" label="节点类型" rules={[{ required: true, message: '请选择' }]}>
            <CompanyRadio.Group
              disabled={editingId !== null}
              onChange={(e) => {
                const t = e.target.value as NodeType
                if (t === 'COMPANY') {
                  form.setFieldsValue({ parentId: 0 })
                } else if (form.getFieldValue('parentId') === 0) {
                  form.setFieldsValue({ parentId: undefined })
                }
              }}
            >
              <CompanyRadio value="COMPANY">公司</CompanyRadio>
              <CompanyRadio value="DEPARTMENT">部门</CompanyRadio>
            </CompanyRadio.Group>
          </Form.Item>
          <Form.Item name="parentId" label="上级节点" rules={[{ required: true, message: '请选择' }]}>
            <CompanyTreeSelect
              treeData={buildParentTreeData(treeData, parentMode, disabledParentIds)}
              placeholder="请选择"
              treeDefaultExpandAll
              allowClear
            />
          </Form.Item>
          <Form.Item name="deptName" label="名称" rules={[{ required: true, message: '请输入' }]}>
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="deptCode" label="编码" rules={[{ required: true, message: '请输入' }]}>
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          {parentMode === 'COMPANY' && (
            <Form.Item
              name="orgLevel"
              label="身份标签"
              rules={[{ required: true, message: '请选择身份标签' }]}
            >
              <CompanySelect options={ORG_LEVEL_OPTIONS} placeholder="请选择" />
            </Form.Item>
          )}
          <Form.Item name="leaderUserId" label="负责人">
            <CompanySelect
              options={leaderOptions}
              placeholder="请选择"
              showSearch
              optionFilterProp="label"
              allowClear
            />
          </Form.Item>
          <Form.Item name="sortOrder" label="显示顺序">
            <CompanyInputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <CompanyRadio.Group>
              <CompanyRadio value={1}>启用</CompanyRadio>
              <CompanyRadio value={0}>停用</CompanyRadio>
            </CompanyRadio.Group>
          </Form.Item>
        </Form>
      </DrawerFormTemplate>

      <CompanyModal
        title={grantDept ? `分配角色 — ${grantDept.deptName}` : '分配角色'}
        open={grantVisible}
        onCancel={() => setGrantVisible(false)}
        footer={null}
        destroyOnHidden
      >
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <CompanySelect
            style={{ flex: 1 }}
            value={grantRoleId}
            onChange={(v) => setGrantRoleId(v)}
            placeholder="请选择要挂载的角色"
            options={roleList.map((r) => ({ label: r.roleName, value: r.id }))}
            allowClear
          />
          <CompanyButton
            type="primary"
            loading={grantLoading}
            disabled={!grantRoleId}
            onClick={handleGrantAdd}
          >
            添加
          </CompanyButton>
        </div>
        {grantedRoles.length === 0 ? (
          <div style={{ color: token.colorTextTertiary, padding: '8px 0' }}>该节点暂未挂载角色</div>
        ) : (
          <Space orientation="vertical" size={8} style={{ width: '100%' }}>
            {grantedRoles.map((g) => (
              <div
                key={g.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '6px 8px',
                  border: `1px solid ${token.colorBorderSecondary}`,
                  borderRadius: 6,
                }}
              >
                <Space size={8}>
                  <CompanyTag color={g.enabled ? 'processing' : 'default'}>{g.roleName}</CompanyTag>
                  {!g.enabled && <span style={{ color: token.colorTextTertiary }}>已停用</span>}
                </Space>
                <CompanyButton size="small" onClick={() => handleGrantRemove(g.id)}>
                  移除
                </CompanyButton>
              </div>
            ))}
          </Space>
        )}
        <div style={{ color: token.colorTextTertiary, fontSize: 12, marginTop: 12 }}>
          挂载的角色自动授予该节点全部用户（含后续加入的用户），移除后立即失效
        </div>
      </CompanyModal>
    </>
  )
}
