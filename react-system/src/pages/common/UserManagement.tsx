import { useEffect, useCallback, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Form, Input, Radio, Checkbox, Space, TreeSelect, Select, InputNumber } from 'antd'
import {
  CompanyButton,
  CompanyDrawer,
  CompanyModal,
  CompanyMessage,
  CompanyTag,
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

interface DeptItem {
  id: number
  parentId?: number
  deptName: string
  deptCode?: string
  sortOrder?: number
  leaderUserId?: number
  status?: number
  userCount?: number
  children?: DeptItem[]
}

interface DeptFormValues {
  deptName: string
  deptCode?: string
  parentId?: number
  leaderUserId?: number
  sortOrder?: number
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

/** 后端嵌套部门树 → 左树扁平节点（parent 指向父节点 key，组件内部按此组装层级） */
function flattenDepts(depts: DeptItem[], parent?: string, out: TreeTableNode[] = []): TreeTableNode[] {
  depts.forEach((d) => {
    out.push({ key: String(d.id), label: d.deptName, parent })
    if (d.children && d.children.length > 0) flattenDepts(d.children, String(d.id), out)
  })
  return out
}

/** 后端嵌套部门树 → TreeSelect 数据（disabledIds 用于编辑时排除自身及子孙） */
function buildDeptTreeData(
  depts: DeptItem[],
  disabledIds: number[] = [],
): Array<{ title: string; value: number; disabled?: boolean; children?: ReturnType<typeof buildDeptTreeData> }> {
  return depts.map((d) => ({
    title: d.deptName,
    value: d.id,
    disabled: disabledIds.includes(d.id),
    children: d.children && d.children.length > 0 ? buildDeptTreeData(d.children, disabledIds) : undefined,
  }))
}

/** 收集某节点及其全部子孙 id（编辑部门时禁止选择自身子树作为父级） */
function collectSubtreeIds(depts: DeptItem[], rootId: number, acc: number[] = []): number[] {
  depts.forEach((d) => {
    if (d.id === rootId) {
      const walk = (node: DeptItem) => {
        acc.push(node.id)
        node.children?.forEach(walk)
      }
      walk(d)
    } else if (d.children && d.children.length > 0) {
      collectSubtreeIds(d.children, rootId, acc)
    }
  })
  return acc
}

/** 按 id 在部门树中查找节点 */
function findDeptById(depts: DeptItem[], id: number): DeptItem | undefined {
  for (const n of depts) {
    if (n.id === id) return n
    const hit = n.children ? findDeptById(n.children, id) : undefined
    if (hit) return hit
  }
  return undefined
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
    render: (_, record) => record.realName || <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>,
  },
  {
    key: 'companyName',
    label: '所属公司',
    width: 140,
    render: (_, record) => record.companyName || <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>,
  },
  {
    key: 'deptName',
    label: '所属部门',
    width: 140,
    render: (_, record) => record.deptName || <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>,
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
      if (domains.length === 0) return <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>
      return <span>{domains.map((d) => d.domainName).join('、')}</span>
    },
  },
  {
    key: 'roles',
    label: '角色',
    width: 160,
    render: (_, record) => {
      const roles = record.roles || []
      if (roles.length === 0) return <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>
      return <span>{roles.map((r) => r.roleName).join('、')}</span>
    },
  },
  { key: 'createTime', label: '创建时间', width: 170 },
]

export default function UserManagement() {
  const menuTitle = useMenuTitle()

  const currentUserId = useAppStore((s) => s.userInfo.id)
  const setUserInfo = useAppStore((s) => s.setUserInfo)

  const { createUser, updateUser, updateUserStatus, resetPassword, fetchUserDomains, assignDomains } = useSysUsers()
  const { fetchAllDomains } = useDomains()

  // 左树当前选中部门（ref 供 fetchData 闭包读取；TreeTableTemplate 以 selectedKey 为 key 重挂载列表区）
  const selectedDeptRef = useRef<string>(ROOT_KEY)

  const [deptTree, setDeptTree] = useState<DeptItem[]>([])
  const [roleList, setRoleList] = useState<RoleItem[]>([])
  const [leaderOptions, setLeaderOptions] = useState<Array<{ label: string; value: number }>>([])

  const [formVisible, setFormVisible] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form] = Form.useForm<UserFormValues>()
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([])

  const [domainVisible, setDomainVisible] = useState(false)
  const [domainLoading, setDomainLoading] = useState(false)
  const [domainUserId, setDomainUserId] = useState<number | null>(null)
  const [allDomains, setAllDomains] = useState<Domain[]>([])
  const [selectedDomainIds, setSelectedDomainIds] = useState<number[]>([])
  /** P3 临时授权：本次新增域的授权期限（undefined=永久；后端差量更新仅作用于新增/复活行） */
  const [domainExpireDays, setDomainExpireDays] = useState<number | undefined>(undefined)

  const [deptModalVisible, setDeptModalVisible] = useState(false)
  const [deptSaving, setDeptSaving] = useState(false)
  const [deptEditing, setDeptEditing] = useState<DeptItem | null>(null)
  const [deptParentId, setDeptParentId] = useState<number | undefined>(undefined)
  const [deptForm] = Form.useForm<DeptFormValues>()

  // 左树选中部门 key（state 版本供「部门挂角色」按钮可用性判断）
  const [selectedDeptKey, setSelectedDeptKey] = useState<string>(ROOT_KEY)

  // 部门挂角色（sys_grant 泛化授权）
  const [grantVisible, setGrantVisible] = useState(false)
  const [grantLoading, setGrantLoading] = useState(false)
  const [grantDept, setGrantDept] = useState<DeptItem | null>(null)
  const [grantedRoles, setGrantedRoles] = useState<GrantRoleItem[]>([])
  const [grantRoleId, setGrantRoleId] = useState<number | undefined>(undefined)

  const navigate = useNavigate()

  /** 加载部门树（左树 + 表单下拉共用） */
  const loadDeptTree = useCallback(async () => {
    try {
      const res = await fetch(API_ENDPOINTS.SYS_DEPTS)
      const json = await res.json()
      if (json.code === 200) setDeptTree(json.data || [])
    } catch { /* ignore */ }
  }, [])

  /** 加载角色列表 + 负责人下拉数据 */
  const loadRolesAndLeaders = useCallback(async () => {
    try {
      const [roleRes, userRes] = await Promise.all([
        fetch(`${API_ENDPOINTS.SYS_ROLES}/all`),
        fetch(`${API_ENDPOINTS.SYS_USERS}?current=1&size=500`),
      ])
      const roleJson = await roleRes.json()
      const userJson = await userRes.json()
      if (roleJson.code === 200) setRoleList(roleJson.data || [])
      if (userJson.code === 200) {
        const users: UserRecord[] = Array.isArray(userJson.data)
          ? userJson.data
          : userJson.data?.records ?? []
        setLeaderOptions(users.map((u) => ({ label: `${u.nickname}（${u.username}）`, value: u.id })))
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    loadDeptTree()
    loadRolesAndLeaders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** 用户列表请求：TreeTableTemplate 列表区契约（切换部门时组件以 selectedKey 重挂载自动触发） */
  const fetchUserList = useCallback(async (params: Record<string, unknown>) => {
    const query = new URLSearchParams()
    query.append('current', String(params.pageNum ?? 1))
    query.append('size', String(params.pageSize ?? 20))
    const deptKey = selectedDeptRef.current
    if (deptKey && deptKey !== ROOT_KEY) query.append('deptId', deptKey)
    ;['username', 'status'].forEach((k) => {
      const v = params[k]
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v))
    })
    const res = await fetch(`${API_ENDPOINTS.SYS_USERS}?${query.toString()}`)
    const json = await res.json()
    if (json.code !== 200) throw new Error(json.message || '请求失败')
    const list: UserRecord[] = Array.isArray(json.data) ? json.data : json.data?.records ?? []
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
    setSelectedDeptKey(key || ROOT_KEY)
  }, [])

  // ---------- 用户表单 ----------

  const openCreate = useCallback(() => {
    setEditingId(null)
    setSelectedRoleIds([])
    form.resetFields()
    const selectedDept = selectedDeptRef.current
    form.setFieldsValue({
      status: 1,
      password: '123123',
      deptId: selectedDept && selectedDept !== ROOT_KEY ? Number(selectedDept) : undefined,
    })
    setFormVisible(true)
  }, [form])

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

  // ---------- 部门表单 ----------

  const openDeptCreate = useCallback((parentId?: number) => {
    setDeptEditing(null)
    setDeptParentId(parentId)
    deptForm.resetFields()
    deptForm.setFieldsValue({ status: 1, parentId, sortOrder: 0 })
    setDeptModalVisible(true)
  }, [deptForm])

  const openDeptEdit = useCallback((dept: DeptItem) => {
    setDeptEditing(dept)
    setDeptParentId(undefined)
    deptForm.setFieldsValue({
      deptName: dept.deptName,
      deptCode: dept.deptCode,
      parentId: dept.parentId,
      leaderUserId: dept.leaderUserId,
      sortOrder: dept.sortOrder ?? 0,
      status: dept.status ?? 1,
    })
    setDeptModalVisible(true)
  }, [deptForm])

  const handleNodeEdit = useCallback((key: string) => {
    const find = (nodes: DeptItem[]): DeptItem | undefined => {
      for (const n of nodes) {
        if (String(n.id) === key) return n
        const hit = n.children ? find(n.children) : undefined
        if (hit) return hit
      }
      return undefined
    }
    const dept = find(deptTree)
    if (dept) openDeptEdit(dept)
  }, [deptTree, openDeptEdit])

  const handleNodeDelete = useCallback((key: string) => {
    const id = Number(key)
    CompanyModal.confirm({
      title: '删除部门',
      content: '删除后不可恢复，确认删除该部门吗？',
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await fetch(`${API_ENDPOINTS.SYS_DEPTS}/${id}`, { method: 'DELETE' })
          const json = await res.json()
          if (json.code === 200) {
            CompanyMessage.success('删除成功')
            loadDeptTree()
          } else {
            CompanyMessage.error(json.message || '删除失败')
          }
        } catch {
          CompanyMessage.error('删除失败，请稍后重试')
        }
      },
    })
  }, [loadDeptTree])

  const handleDeptSubmit = useCallback(async () => {
    try {
      const values = await deptForm.validateFields()
      setDeptSaving(true)
      const payload = {
        deptName: values.deptName,
        deptCode: values.deptCode,
        parentId: values.parentId,
        leaderUserId: values.leaderUserId,
        sortOrder: values.sortOrder ?? 0,
        status: values.status,
      }
      let ok = false
      if (deptEditing) {
        const res = await fetch(`${API_ENDPOINTS.SYS_DEPTS}/${deptEditing.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        ok = json.code === 200
      } else {
        const res = await fetch(API_ENDPOINTS.SYS_DEPTS, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        ok = json.code === 200
      }
      if (ok) {
        CompanyMessage.success(deptEditing ? '编辑成功' : '新增成功')
        setDeptModalVisible(false)
        loadDeptTree()
      } else {
        CompanyMessage.error(deptEditing ? '编辑失败' : '新增失败')
      }
    } catch {
      /* 校验失败 */
    } finally {
      setDeptSaving(false)
    }
  }, [deptForm, deptEditing, loadDeptTree])

  // ---------- 部门挂角色（sys_grant 泛化授权，V2.1 §4.3） ----------

  const loadGrantedRoles = useCallback(async (deptId: number) => {
    setGrantLoading(true)
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_GRANTS}/DEPT/${deptId}/roles`)
      const json = await res.json()
      if (json.code === 200) {
        setGrantedRoles(json.data || [])
      } else {
        CompanyMessage.error(json.message || '加载部门角色失败')
      }
    } catch {
      CompanyMessage.error('加载部门角色失败')
    } finally {
      setGrantLoading(false)
    }
  }, [])

  const openGrantModal = useCallback(() => {
    const deptKey = selectedDeptRef.current
    if (!deptKey || deptKey === ROOT_KEY) {
      CompanyMessage.warning('请先在左侧选择部门')
      return
    }
    const dept = findDeptById(deptTree, Number(deptKey))
    if (!dept) {
      CompanyMessage.warning('请先在左侧选择部门')
      return
    }
    setGrantDept(dept)
    setGrantRoleId(undefined)
    setGrantedRoles([])
    setGrantVisible(true)
    loadGrantedRoles(dept.id)
  }, [deptTree, loadGrantedRoles])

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

  // ---------- 左树数据 ----------

  const treeData = flattenDepts(deptTree)

  const deptDisabledIds = deptEditing ? collectSubtreeIds(deptTree, deptEditing.id) : []
  const deptTreeSelectData = buildDeptTreeData(deptTree, deptDisabledIds)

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
        onNodeAdd={(key) => openDeptCreate(Number(key))}
        onNodeEdit={handleNodeEdit}
        onNodeDelete={handleNodeDelete}
        onTreeAdd={() => openDeptCreate(undefined)}
        treeAddText="新增部门"
        treeWidth={260}
        toolbarRightExtra={
          <Space>
            <CompanyButton disabled={selectedDeptKey === ROOT_KEY} onClick={openGrantModal}>
              部门挂角色
            </CompanyButton>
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
          render: (record: UserRecord, _index: number) => (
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
            <Input placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item
            name="nickname"
            label="昵称"
            rules={[{ required: true, message: '请输入' }]}
          >
            <Input placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="realName" label="真实姓名">
            <Input placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={editingId === null ? [{ required: true, message: '请输入' }] : []}
            extra={editingId !== null ? '留空则不修改密码' : '默认密码 123123，可修改'}
          >
            <Input.Password placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="deptId" label="所属部门">
            <TreeSelect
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
            <Select
              mode="multiple"
              placeholder="请选择"
              onChange={(values) => setSelectedRoleIds(values as number[])}
              options={roleList.map((r) => ({ label: r.roleName, value: r.id }))}
              allowClear
            />
          </Form.Item>
          <Form.Item name="phone" label="手机号">
            <Input placeholder="请输入手机号" maxLength={20} />
          </Form.Item>
          <Form.Item name="email" label="邮箱">
            <Input placeholder="请输入邮箱" maxLength={100} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Radio.Group>
              <Radio value={1}>启用</Radio>
              <Radio value={0}>禁用</Radio>
            </Radio.Group>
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
          <span style={{ color: 'rgba(0,0,0,0.45)' }}>暂无可分配的域</span>
        ) : (
          <>
            <Checkbox.Group
              value={selectedDomainIds}
              onChange={(values) => setSelectedDomainIds(values as number[])}
              style={{ width: '100%' }}
            >
              <Space direction="vertical" style={{ width: '100%' }}>
                {allDomains.map((domain) => (
                  <Checkbox key={domain.id} value={domain.id}>
                    {domain.domainName}
                    <span style={{ color: 'rgba(0,0,0,0.45)', marginLeft: 8 }}>
                      ({domain.domainKey})
                    </span>
                  </Checkbox>
                ))}
              </Space>
            </Checkbox.Group>
            <div style={{ marginTop: 16, borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 12 }}>
              <div style={{ marginBottom: 8 }}>新增域授权期限</div>
              <Radio.Group
                value={domainExpireDays ?? 'permanent'}
                onChange={(e) =>
                  setDomainExpireDays(e.target.value === 'permanent' ? undefined : e.target.value)
                }
              >
                <Space direction="vertical">
                  <Radio value="permanent">永久</Radio>
                  <Radio value={1}>1 天（临时）</Radio>
                  <Radio value={7}>7 天（临时）</Radio>
                  <Radio value={15}>15 天（临时）</Radio>
                  <Radio value={30}>30 天（临时）</Radio>
                </Space>
              </Radio.Group>
              <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, marginTop: 8 }}>
                期限仅对本次新增的域生效，已有授权保持不变；临时授权到期后次日自动回收。
              </div>
            </div>
          </>
        )}
      </CompanyDrawer>

      <CompanyModal
        title={deptEditing ? '编辑部门' : deptParentId ? '新增子部门' : '新增部门'}
        open={deptModalVisible}
        onCancel={() => setDeptModalVisible(false)}
        onOk={handleDeptSubmit}
        confirmLoading={deptSaving}
        destroyOnHidden
      >
        <Form form={deptForm} layout="vertical">
          <Form.Item
            name="deptName"
            label="部门名称"
            rules={[{ required: true, message: '请输入' }]}
          >
            <Input placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="deptCode" label="部门编码">
            <Input placeholder="请输入" maxLength={50} />
          </Form.Item>
          <Form.Item name="parentId" label="上级部门">
            <TreeSelect
              treeData={deptTreeSelectData}
              placeholder={deptEditing ? '不选则为顶级部门' : '不选则为顶级部门'}
              allowClear
              treeDefaultExpandAll
            />
          </Form.Item>
          <Form.Item name="leaderUserId" label="部门负责人">
            <Select
              placeholder="请选择"
              options={leaderOptions}
              showSearch
              optionFilterProp="label"
              allowClear
            />
          </Form.Item>
          <Form.Item name="sortOrder" label="排序">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Radio.Group>
              <Radio value={1}>启用</Radio>
              <Radio value={0}>禁用</Radio>
            </Radio.Group>
          </Form.Item>
        </Form>
      </CompanyModal>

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
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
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
                background: 'rgba(0,0,0,0.04)',
                borderRadius: 8,
                userSelect: 'all',
              }}
            >
              {resetPwdInfo.password}
            </div>
            <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
              请立即复制并告知用户，此弹窗关闭后无法再次查看。
            </div>
          </Space>
        )}
      </CompanyModal>

      <CompanyModal
        title={grantDept ? `部门挂角色 — ${grantDept.deptName}` : '部门挂角色'}
        open={grantVisible}
        onCancel={() => setGrantVisible(false)}
        footer={null}
        destroyOnHidden
      >
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Select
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
          <div style={{ color: 'rgba(0,0,0,0.45)', padding: '8px 0' }}>该部门暂未挂载角色</div>
        ) : (
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            {grantedRoles.map((g) => (
              <div
                key={g.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '6px 8px',
                  border: '1px solid rgba(0,0,0,0.08)',
                  borderRadius: 6,
                }}
              >
                <Space size={8}>
                  <CompanyTag color={g.enabled ? 'processing' : 'default'}>{g.roleName}</CompanyTag>
                  {!g.enabled && <span style={{ color: 'rgba(0,0,0,0.45)' }}>已停用</span>}
                </Space>
                <CompanyButton size="small" onClick={() => handleGrantRemove(g.id)}>
                  移除
                </CompanyButton>
              </div>
            ))}
          </Space>
        )}
        <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, marginTop: 12 }}>
          挂载的角色自动授予该部门全部用户（含后续加入的用户），移除后立即失效
        </div>
      </CompanyModal>
    </>
  )
}
