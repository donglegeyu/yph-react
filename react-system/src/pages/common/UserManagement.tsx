import { useEffect, useCallback, useMemo, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
// eslint-disable-next-line no-restricted-imports -- Form.useForm / Space / theme.useToken 均为 company-ui 白名单用法
import { Form, Space, theme } from 'antd'
import {
  CompanyButton,
  CompanyCheckbox,
  CompanyDrawer,
  CompanyInput,
  CompanyMessage,
  CompanyModal,
  CompanyRadio,
  CompanySelect,
  CompanyTag,
  CompanyTreeSelect,
  TreeTableTemplate,
  ActionCell,
  type TreeTableNode,
  type StatisticsColumn,
  type StatisticsFilterField,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { useMenuTitle, useSysUsers, useDomains } from '@/hooks'
import type { Domain } from '@/hooks'
import { useAppStore } from '@/store/app'
import { ORG_LEVEL_TAG, buildOrgNodeIndex, resolveOrgLevel } from '@/utils/orgTree'

/** 左树虚拟根节点 key：选中时查询全部用户（不带 deptId） */
const ROOT_KEY = '__all__'

interface DomainBrief {
  id: number
  domainName: string
}

interface RoleBrief {
  id: number
  roleName: string
  roleCode: string
}

interface UserRecord {
  [key: string]: unknown
  id: number
  username: string
  nickname: string
  realName?: string
  deptId?: number
  deptName?: string
  companyId?: number
  companyName?: string
  phone?: string
  email?: string
  status: number
  domains?: DomainBrief[]
  roles?: RoleBrief[]
  createTime: string
  updateTime: string
}

interface UserFormValues {
  username: string
  nickname: string
  realName?: string
  password?: string
  deptId?: number
  phone?: string
  email?: string
  status: number
  roleIds?: number[]
}

interface OrgFormValues {
  nodeType: 'COMPANY' | 'DEPARTMENT'
  parentId?: number
  deptName: string
  deptCode: string
  orgLevel?: string
  status: number
}

interface DeptItem {
  id: number
  parentId?: number
  deptName: string
  deptCode?: string
  nodeType?: string
  orgLevel?: string | null
  sortOrder?: number
  leaderUserId?: number
  status?: number
  userCount?: number
  children?: DeptItem[]
}

interface RoleItem {
  id: number
  roleName: string
  roleCode: string
}

/** 后端嵌套组织树 → 左树扁平节点（公司/本部/部门完整层级，点击节点按子树筛选成员；成员数不为 0 时名称后追加 (N)） */
function flattenDepts(depts: DeptItem[], parent?: string, out: TreeTableNode[] = []): TreeTableNode[] {
  depts.forEach((d) => {
    const label = d.userCount && d.userCount > 0 ? `${d.deptName} (${d.userCount})` : d.deptName
    out.push({ key: String(d.id), label, parent })
    if (d.children && d.children.length > 0) flattenDepts(d.children, String(d.id), out)
  })
  return out
}

/** 按 id 在嵌套组织树中查找节点 */
function findDeptNode(depts: DeptItem[], id: number): DeptItem | null {
  for (const d of depts) {
    if (d.id === id) return d
    const hit = d.children ? findDeptNode(d.children, id) : null
    if (hit) return hit
  }
  return null
}

/** 后端嵌套部门树 → TreeSelect 数据（公司节点置灰展示层级但不可选——成员只能挂部门） */
function buildDeptTreeData(
  depts: DeptItem[],
): Array<{ title: string; value: number; disabled?: boolean; children?: ReturnType<typeof buildDeptTreeData> }> {
  return depts.map((d) => ({
    title: d.nodeType === 'COMPANY' ? `${d.deptName}（公司）` : d.deptName,
    value: d.id,
    disabled: d.nodeType === 'COMPANY',
    children: d.children && d.children.length > 0 ? buildDeptTreeData(d.children) : undefined,
  }))
}

interface OrgParentOption {
  title: string
  value: number
  children?: OrgParentOption[]
}

/** 新增组织的上级节点选项：部门可选任意节点；公司只能挂「作为一级组织」或其他公司（后端约束一致） */
function buildOrgParentOptions(depts: DeptItem[], mode: 'COMPANY' | 'DEPARTMENT'): OrgParentOption[] {
  if (mode === 'COMPANY') {
    const companies: OrgParentOption[] = []
    const walk = (nodes: DeptItem[]) => {
      nodes.forEach((d) => {
        if (d.nodeType === 'COMPANY') companies.push({ title: d.deptName, value: d.id })
        if (d.children && d.children.length > 0) walk(d.children)
      })
    }
    walk(depts)
    return [{ title: '作为一级组织', value: 0 }, ...companies]
  }
  return depts.map((d) => ({
    title: d.nodeType === 'COMPANY' ? `${d.deptName}（公司）` : d.deptName,
    value: d.id,
    children: d.children && d.children.length > 0 ? buildOrgParentOptions(d.children, mode) : undefined,
  }))
}

const filterFields: StatisticsFilterField[] = [
  {
    key: 'status',
    label: '状态',
    type: 'select',
    placeholder: '请选择',
    options: [
      { label: '启用', value: 1 },
      { label: '禁用', value: 0 },
    ],
  },
]

const columns: StatisticsColumn<UserRecord>[] = [
  { key: 'username', label: '用户名', width: 140 },
  { key: 'nickname', label: '昵称', width: 120 },
  {
    key: 'realName',
    label: '真实姓名',
    width: 120,
    render: (_, record) => record.realName || <span style={{ color: 'var(--color-text-tertiary)' }}>--</span>,
  },
  {
    key: 'companyName',
    label: '所属公司',
    width: 140,
    render: (_, record) => record.companyName || <span style={{ color: 'var(--color-text-tertiary)' }}>--</span>,
  },
  {
    key: 'deptName',
    label: '所属部门',
    width: 140,
    render: (_, record) => record.deptName || <span style={{ color: 'var(--color-text-tertiary)' }}>--</span>,
  },
  {
    key: 'status',
    label: '状态',
    width: 90,
    render: (_, record) => (
      <CompanyTag color={record.status === 1 ? 'success' : 'default'}>
        {record.status === 1 ? '启用' : '禁用'}
      </CompanyTag>
    ),
  },
  {
    key: 'domains',
    label: '关联域',
    width: 200,
    render: (_, record) => {
      const domains = record.domains || []
      if (domains.length === 0) return <span style={{ color: 'var(--color-text-tertiary)' }}>--</span>
      return <span>{domains.map((d) => d.domainName).join('、')}</span>
    },
  },
  {
    key: 'roles',
    label: '角色',
    width: 160,
    render: (_, record) => {
      const roles = record.roles || []
      if (roles.length === 0) return <span style={{ color: 'var(--color-text-tertiary)' }}>--</span>
      return <span>{roles.map((r) => r.roleName).join('、')}</span>
    },
  },
  { key: 'createTime', label: '创建时间', width: 170 },
]

export default function UserManagement() {
  const menuTitle = useMenuTitle()
  const { token } = theme.useToken()

  const currentUserId = useAppStore((s) => s.userInfo.id)
  const setUserInfo = useAppStore((s) => s.setUserInfo)

  const { createUser, updateUser, updateUserStatus, resetPassword, fetchUserDomains, assignDomains } = useSysUsers()
  const { fetchAllDomains } = useDomains()

  // 左树当前选中部门（ref 供 fetchData 闭包读取；TreeTableTemplate 以 selectedKey 为 key 重挂载列表区）
  const selectedDeptRef = useRef<string>(ROOT_KEY)

  const [deptTree, setDeptTree] = useState<DeptItem[]>([])
  const [selectedTreeKey, setSelectedTreeKey] = useState<string>(ROOT_KEY)
  const [roleList, setRoleList] = useState<RoleItem[]>([])

  const [formVisible, setFormVisible] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form] = Form.useForm<UserFormValues>()
  const [orgForm] = Form.useForm<OrgFormValues>()
  const [orgModalOpen, setOrgModalOpen] = useState(false)
  const [orgSubmitting, setOrgSubmitting] = useState(false)
  const orgNodeType = Form.useWatch('nodeType', orgForm)
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([])

  const [domainVisible, setDomainVisible] = useState(false)
  const [domainLoading, setDomainLoading] = useState(false)
  const [domainUserId, setDomainUserId] = useState<number | null>(null)
  const [allDomains, setAllDomains] = useState<Domain[]>([])
  const [selectedDomainIds, setSelectedDomainIds] = useState<number[]>([])
  /** P3 临时授权：本次新增域的授权期限（undefined=永久；后端差量更新仅作用于新增/复活行） */
  const [domainExpireDays, setDomainExpireDays] = useState<number | undefined>(undefined)

  const navigate = useNavigate()

  /** 加载部门树（左树 + 表单下拉共用） */
  const loadDeptTree = useCallback(async () => {
    try {
      const res = await fetch(API_ENDPOINTS.SYS_DEPTS)
      const json = await res.json()
      if (json.code === 200) setDeptTree(json.data || [])
    } catch { /* ignore */ }
  }, [])

  /** 加载角色列表（用户表单角色下拉） */
  const loadRoles = useCallback(async () => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_ROLES}/all`)
      const json = await res.json()
      if (json.code === 200) setRoleList(json.data || [])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    void (async () => {
      await loadDeptTree()
      await loadRoles()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** 用户列表请求：TreeTableTemplate 列表区契约（切换部门时组件以 selectedKey 重挂载自动触发） */
  const fetchUserList = useCallback(async (params: Record<string, unknown>) => {
    const query = new URLSearchParams()
    query.append('pageNum', String(params.pageNum ?? 1))
    query.append('pageSize', String(params.pageSize ?? 20))
    const deptKey = selectedDeptRef.current
    if (deptKey && deptKey !== ROOT_KEY) query.append('deptId', deptKey)
    ;['username', 'status'].forEach((k) => {
      const v = params[k]
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v))
    })
    const res = await fetch(`${API_ENDPOINTS.SYS_USERS}?${query.toString()}`)
    const json = await res.json()
    if (json.code !== 200) throw new Error(json.message || '请求失败')
    const list: UserRecord[] = Array.isArray(json.data) ? json.data : json.data?.list ?? []
    const total = json.total ?? json.data?.total ?? list.length
    return {
      list,
      total,
      pageNum: Number(params.pageNum ?? 1),
      pageSize: Number(params.pageSize ?? 20),
    }
  }, [])

  const handleTreeSelect = useCallback((key: string) => {
    selectedDeptRef.current = key || ROOT_KEY
    setSelectedTreeKey(key || ROOT_KEY)
  }, [])

  // ---------- 用户表单 ----------

  const openCreate = useCallback(() => {
    setEditingId(null)
    setSelectedRoleIds([])
    form.resetFields()
    const selectedDept = selectedDeptRef.current
    // 公司节点不能直挂成员（后端校验），仅部门/本部节点预填
    const deptNode =
      selectedDept && selectedDept !== ROOT_KEY ? findDeptNode(deptTree, Number(selectedDept)) : null
    form.setFieldsValue({
      status: 1,
      password: '123123',
      deptId: deptNode && deptNode.nodeType !== 'COMPANY' ? deptNode.id : undefined,
    })
    setFormVisible(true)
  }, [form, deptTree])

  const openEdit = useCallback((record: UserRecord) => {
    setEditingId(record.id)
    setSelectedRoleIds((record.roles || []).map((r) => r.id))
    form.setFieldsValue({
      username: record.username,
      nickname: record.nickname,
      realName: record.realName,
      deptId: record.deptId,
      phone: record.phone,
      email: record.email,
      status: record.status,
      roleIds: (record.roles || []).map((r) => r.id),
    })
    setFormVisible(true)
  }, [form])

  const handleFormSubmit = useCallback(async () => {
    try {
      const values = await form.validateFields()
      setFormLoading(true)
      const payload = { ...values, roleIds: values.roleIds ?? selectedRoleIds }

      if (editingId === null) {
        const newId = await createUser(payload)
        if (newId !== null) {
          CompanyMessage.success('新增成功')
          setFormVisible(false)
          loadDeptTree()
        } else {
          CompanyMessage.error('新增失败，请稍后重试')
        }
      } else {
        const ok = await updateUser(editingId, payload)
        if (ok) {
          CompanyMessage.success('编辑成功')
          setFormVisible(false)
          loadDeptTree()
          if (editingId === currentUserId) {
            setUserInfo({
              id: editingId,
              username: values.username,
              nickname: values.nickname,
              realName: values.realName,
            })
          }
        } else {
          CompanyMessage.error('编辑失败，请稍后重试')
        }
      }
    } catch {
      /* 校验失败 */
    } finally {
      setFormLoading(false)
    }
  }, [form, editingId, selectedRoleIds, createUser, updateUser, loadDeptTree, currentUserId, setUserInfo])

  const handleToggleStatus = useCallback(async (record: UserRecord) => {
    const newStatus = record.status === 1 ? 0 : 1
    const ok = await updateUserStatus(record.id, newStatus)
    if (ok) {
      CompanyMessage.success(newStatus === 1 ? '已启用' : '已禁用')
    } else {
      CompanyMessage.error('操作失败，请稍后重试')
    }
  }, [updateUserStatus])

  const [resetPwdInfo, setResetPwdInfo] = useState<{ username: string; password: string } | null>(null)

  const handleResetPassword = useCallback(async (record: UserRecord) => {
    const pwd = await resetPassword(record.id)
    if (pwd !== null) {
      setResetPwdInfo({ username: record.username, password: pwd })
    } else {
      CompanyMessage.error('重置失败，请稍后重试')
    }
  }, [resetPassword])

  const openAssignDomains = useCallback(async (record: UserRecord) => {
    setDomainUserId(record.id)
    setSelectedDomainIds([])
    setDomainExpireDays(undefined)
    setDomainVisible(true)
    const [domains, userDomains] = await Promise.all([
      fetchAllDomains(),
      fetchUserDomains(record.id),
    ])
    setAllDomains(domains)
    setSelectedDomainIds(userDomains.map((d) => d.id))
  }, [fetchAllDomains, fetchUserDomains])

  const handleAssignDomains = useCallback(async () => {
    if (domainUserId === null) return
    setDomainLoading(true)
    const ok = await assignDomains(domainUserId, selectedDomainIds, domainExpireDays)
    setDomainLoading(false)
    if (ok) {
      CompanyMessage.success('域分配已更新')
      setDomainVisible(false)
    } else {
      CompanyMessage.error('分配失败，请稍后重试')
    }
  }, [domainUserId, selectedDomainIds, domainExpireDays, assignDomains])

  // ---------- 左树数据 ----------

  const treeData = flattenDepts(deptTree)

  /** 部门继承所属公司身份（面包屑右侧标签）：公司取自身，部门沿父链向上继承 */
  const deptIndex = useMemo(() => buildOrgNodeIndex(deptTree), [deptTree])
  const selectedDept = selectedTreeKey !== ROOT_KEY ? findDeptNode(deptTree, Number(selectedTreeKey)) : null
  const selectedOrgLevel = selectedDept ? resolveOrgLevel(deptIndex, selectedDept.id) : null

  /** 新增组织（公司/部门）弹窗，与组织管理页共用 /api/sys-depts 接口 */
  const openOrgCreate = useCallback(() => {
    orgForm.resetFields()
    setOrgModalOpen(true)
  }, [orgForm])

  const submitOrgCreate = useCallback(async () => {
    try {
      const values = await orgForm.validateFields()
      setOrgSubmitting(true)
      const payload: OrgFormValues = { ...values }
      // 部门节点不携带身份标签（后端亦强制置空）
      if (payload.nodeType !== 'COMPANY') payload.orgLevel = undefined
      const res = await fetch(API_ENDPOINTS.SYS_DEPTS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success('组织已创建')
        setOrgModalOpen(false)
        await loadDeptTree()
      } else {
        CompanyMessage.error(json.message || '新增组织失败')
      }
    } catch {
      /* 表单校验失败 */
    } finally {
      setOrgSubmitting(false)
    }
  }, [orgForm, loadDeptTree])

  const orgParentOptions = useMemo(
    () => buildOrgParentOptions(deptTree, orgNodeType ?? 'DEPARTMENT'),
    [deptTree, orgNodeType],
  )

  const nodeInfoExtra = selectedDept ? (
    <>
      <CompanyTag color={selectedDept.nodeType === 'COMPANY' ? 'processing' : 'default'}>
        {selectedDept.nodeType === 'COMPANY' ? '公司' : '部门'}
      </CompanyTag>
      {selectedOrgLevel && ORG_LEVEL_TAG[selectedOrgLevel] ? (
        <CompanyTag color={ORG_LEVEL_TAG[selectedOrgLevel].color}>{ORG_LEVEL_TAG[selectedOrgLevel].label}</CompanyTag>
      ) : null}
    </>
  ) : null

  return (
    <>
      <TreeTableTemplate<UserRecord>
        title={menuTitle || '用户管理'}
        viewEndpoint={API_ENDPOINTS.SYS_USER_VIEWS}
        treeData={treeData}
        rootNode={{ key: ROOT_KEY, label: '全部组织' }}
        treeSearchPlaceholder="搜索部门名称"
        defaultSelectedKey={ROOT_KEY}
        onTreeSelect={handleTreeSelect}
        treeAddArea={
          <>
            <CompanyButton color="primary" variant="outlined" onClick={openOrgCreate}>
              新增组织
            </CompanyButton>
            <CompanyButton onClick={() => navigate('/organization-management')}>组织管理</CompanyButton>
          </>
        }
        nodeInfoExtra={nodeInfoExtra}
        toolbarRightExtra={
          <Space>
            <CompanyButton type="primary" onClick={openCreate}>
              新增用户
            </CompanyButton>
          </Space>
        }
        searchKey="username"
        searchPlaceholder="搜索用户名"
        filterFields={filterFields}
        columns={columns}
        actionColumn={{
          width: 200,
          title: '操作',
          render: (record: UserRecord) => (
            <ActionCell
              buttons={[
                { key: 'detail', label: '详情', onClick: () => navigate(`/user-management/${record.id}`) },
                { key: 'edit', label: '编辑', onClick: () => openEdit(record) },
                { key: 'domain', label: '分配域', onClick: () => openAssignDomains(record) },
                { key: 'resetPwd', label: '重置密码', onClick: () => handleResetPassword(record) },
                { key: 'toggle', label: record.status === 1 ? '禁用' : '启用', onClick: () => handleToggleStatus(record) },
              ]}
            />
          ),
        }}
        fetchData={fetchUserList}
        defaultPageSize={20}
        rowKey="id"
      />

      <CompanyDrawer
        title={editingId === null ? '新增用户' : '编辑用户'}
        open={formVisible}
        onClose={() => setFormVisible(false)}
        size={480}
        destroyOnHidden
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <CompanyButton onClick={() => setFormVisible(false)}>取消</CompanyButton>
            <CompanyButton type="primary" loading={formLoading} onClick={handleFormSubmit}>
              确定
            </CompanyButton>
          </div>
        }
      >
        <Form form={form} layout="vertical" initialValues={{ status: 1 }}>
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入' }]}
          >
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item
            name="nickname"
            label="昵称"
            rules={[{ required: true, message: '请输入' }]}
          >
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="realName" label="真实姓名">
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={editingId === null ? [{ required: true, message: '请输入' }] : []}
            extra={editingId !== null ? '留空则不修改密码' : '默认密码 123123，可修改'}
          >
            <CompanyInput.Password placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="deptId" label="所属部门">
            <CompanyTreeSelect
              treeData={buildDeptTreeData(deptTree)}
              placeholder="请选择"
              allowClear
              treeDefaultExpandAll
            />
          </Form.Item>
          <Form.Item
            name="roleIds"
            label="角色"
            rules={[{ required: true, message: '请选择' }]}
          >
            <CompanySelect
              mode="multiple"
              placeholder="请选择"
              onChange={(values) => setSelectedRoleIds(values as number[])}
              options={roleList.map((r) => ({ label: r.roleName, value: r.id }))}
              allowClear
            />
          </Form.Item>
          <Form.Item name="phone" label="手机号">
            <CompanyInput placeholder="请输入手机号" maxLength={20} />
          </Form.Item>
          <Form.Item name="email" label="邮箱">
            <CompanyInput placeholder="请输入邮箱" maxLength={100} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <CompanyRadio.Group>
              <CompanyRadio value={1}>启用</CompanyRadio>
              <CompanyRadio value={0}>禁用</CompanyRadio>
            </CompanyRadio.Group>
          </Form.Item>
        </Form>
      </CompanyDrawer>

      <CompanyDrawer
        title="分配域"
        open={domainVisible}
        onClose={() => setDomainVisible(false)}
        size={420}
        destroyOnHidden
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <CompanyButton onClick={() => setDomainVisible(false)}>取消</CompanyButton>
            <CompanyButton type="primary" loading={domainLoading} onClick={handleAssignDomains}>
              确定
            </CompanyButton>
          </div>
        }
      >
        {allDomains.length === 0 ? (
          <span style={{ color: token.colorTextTertiary }}>暂无可分配的域</span>
        ) : (
          <>
            <CompanyCheckbox.Group
              value={selectedDomainIds}
              onChange={(values) => setSelectedDomainIds(values as number[])}
              style={{ width: '100%' }}
            >
              <Space orientation="vertical" style={{ width: '100%' }}>
                {allDomains.map((domain) => (
                  <CompanyCheckbox key={domain.id} value={domain.id}>
                    {domain.domainName}
                    <span style={{ color: token.colorTextTertiary, marginLeft: 8 }}>
                      ({domain.domainKey})
                    </span>
                  </CompanyCheckbox>
                ))}
              </Space>
            </CompanyCheckbox.Group>
            <div style={{ marginTop: 16, borderTop: `1px solid ${token.colorBorderSecondary}`, paddingTop: 12 }}>
              <div style={{ marginBottom: 8 }}>新增域授权期限</div>
              <CompanyRadio.Group
                value={domainExpireDays ?? 'permanent'}
                onChange={(e) =>
                  setDomainExpireDays(e.target.value === 'permanent' ? undefined : e.target.value)
                }
              >
                <Space orientation="vertical">
                  <CompanyRadio value="permanent">永久</CompanyRadio>
                  <CompanyRadio value={1}>1 天（临时）</CompanyRadio>
                  <CompanyRadio value={7}>7 天（临时）</CompanyRadio>
                  <CompanyRadio value={15}>15 天（临时）</CompanyRadio>
                  <CompanyRadio value={30}>30 天（临时）</CompanyRadio>
                </Space>
              </CompanyRadio.Group>
              <div style={{ color: token.colorTextTertiary, fontSize: 12, marginTop: 8 }}>
                期限仅对本次新增的域生效，已有授权保持不变；临时授权到期后次日自动回收。
              </div>
            </div>
          </>
        )}
      </CompanyDrawer>

      <CompanyModal
        title="密码已重置"
        open={resetPwdInfo !== null}
        onCancel={() => setResetPwdInfo(null)}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <CompanyButton onClick={() => setResetPwdInfo(null)}>关闭</CompanyButton>
            <CompanyButton
              type="primary"
              onClick={() => {
                if (resetPwdInfo) {
                  navigator.clipboard.writeText(resetPwdInfo.password)
                  CompanyMessage.success('新密码已复制到剪贴板')
                }
              }}
            >
              复制密码
            </CompanyButton>
          </div>
        }
      >
        {resetPwdInfo && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <div>
              用户 <strong>{resetPwdInfo.username}</strong> 的新密码为：
            </div>
            <div
              style={{
                fontFamily: 'monospace',
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: 2,
                textAlign: 'center',
                padding: '12px 0',
                background: token.colorFillQuaternary,
                borderRadius: 8,
                userSelect: 'all',
              }}
            >
              {resetPwdInfo.password}
            </div>
            <div style={{ color: token.colorTextTertiary, fontSize: 12 }}>
              请立即复制并告知用户，此弹窗关闭后无法再次查看。
            </div>
          </Space>
        )}
      </CompanyModal>

      <CompanyModal
        title="新增组织"
        open={orgModalOpen}
        confirmLoading={orgSubmitting}
        onOk={submitOrgCreate}
        onCancel={() => setOrgModalOpen(false)}
        okText="确定"
        cancelText="取消"
        width={480}
      >
        <Form form={orgForm} layout="vertical" initialValues={{ nodeType: 'DEPARTMENT', status: 1 }}>
          <Form.Item name="nodeType" label="节点类型" rules={[{ required: true, message: '请选择' }]}>
            <CompanyRadio.Group
              onChange={() => {
                // 切换类型后上级节点需重选（公司挂根/公司，部门挂公司或部门）
                if (orgForm.getFieldValue('parentId') === 0) {
                  orgForm.setFieldsValue({ parentId: undefined })
                }
              }}
            >
              <CompanyRadio value="DEPARTMENT">部门</CompanyRadio>
              <CompanyRadio value="COMPANY">公司</CompanyRadio>
            </CompanyRadio.Group>
          </Form.Item>
          <Form.Item name="parentId" label="上级节点" rules={[{ required: true, message: '请选择' }]}>
            <CompanyTreeSelect
              treeData={orgParentOptions}
              placeholder="请选择"
              treeDefaultExpandAll
            />
          </Form.Item>
          <Form.Item name="deptName" label="名称" rules={[{ required: true, message: '请输入' }]}>
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="deptCode" label="编码" rules={[{ required: true, message: '请输入' }]}>
            <CompanyInput placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(cur, prev) => cur.nodeType !== prev.nodeType}
          >
            {({ getFieldValue }) =>
              getFieldValue('nodeType') === 'COMPANY' ? (
                <Form.Item name="orgLevel" label="身份标签" rules={[{ required: true, message: '请选择' }]}>
                  <CompanySelect
                    placeholder="请选择"
                    options={Object.entries(ORG_LEVEL_TAG).map(([value, t]) => ({ value, label: t.label }))}
                    allowClear
                  />
                </Form.Item>
              ) : null
            }
          </Form.Item>
          <Form.Item name="status" label="状态">
            <CompanyRadio.Group>
              <CompanyRadio value={1}>启用</CompanyRadio>
              <CompanyRadio value={0}>禁用</CompanyRadio>
            </CompanyRadio.Group>
          </Form.Item>
        </Form>
      </CompanyModal>
    </>
  )
}
