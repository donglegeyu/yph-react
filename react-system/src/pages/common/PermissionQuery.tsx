import { useCallback, useEffect, useState } from 'react'
import { Select, Card, Descriptions, Tag, Space, Tree, Empty, Spin, Tabs, Alert, Row, Col, Table } from 'antd'
import type { TreeDataNode } from 'antd'
import { CompanyButton, CompanyTag } from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { useMenuTitle } from '@/hooks'

interface UserOption {
  id: number
  username: string
  nickname: string
  realName?: string
  deptId?: number
}

interface RoleBrief {
  id: number
  roleName: string
  roleCode: string
}

interface MenuNode {
  id: number
  key: string
  label: string
  path: string
  menuCategory: string
  parentId: number
  children?: MenuNode[]
}

interface DataScopeInfo {
  type: number
  description: string
  deptIds: number[]
  deptNames: string[]
}

interface DomainItem {
  id: number
  domainName: string
  domainKey: string
}

interface PermissionData {
  user: UserOption & { deptName?: string; status?: number; userType?: string }
  domains: DomainItem[]
  rbac: {
    userId?: number
    username?: string
    deptId?: number
    deptName?: string
    companyId?: number
    companyName?: string
    roles: RoleBrief[]
    menus: MenuNode[]
    permissions: string[]
    dataScope: DataScopeInfo
  }
}

function buildTreeData(menus: MenuNode[]): TreeDataNode[] {
  return menus.map((m) => ({
    key: m.id,
    title: (
      <Space size={4}>
        <span>{m.label}</span>
        {m.menuCategory && (
          <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
            [{m.menuCategory === 'M' ? '目录' : m.menuCategory === 'C' ? '菜单' : m.menuCategory === 'F' ? '按钮' : m.menuCategory}]
          </span>
        )}
      </Space>
    ),
    children: m.children && m.children.length > 0 ? buildTreeData(m.children) : undefined,
  }))
}

// ==================== 差异诊断（V2.1 §4.6「为什么看不到」） ====================

interface DiagnoseMenuItem {
  menuId: number
  key?: string
  name?: string
  path?: string
  sort?: number | null
}

interface DiagnoseVO {
  user: { id: number; username: string; nickname?: string; userType?: string }
  domain: { id: number; name?: string }
  gateCard: { held: boolean; message?: string }
  platform: boolean
  domainMenus: DiagnoseMenuItem[]
  roleQuotas: { roleId: number; roleName?: string; menus: DiagnoseMenuItem[] }[]
  visibleMenus: DiagnoseMenuItem[]
  diff: {
    onShelfNoQuota: DiagnoseMenuItem[]
    hasQuotaNoShelf: DiagnoseMenuItem[]
    message?: string
  }
}

function MenuTags({ items, color }: { items: DiagnoseMenuItem[]; color: string }) {
  if (items.length === 0) {
    return <span style={{ color: 'rgba(0,0,0,0.45)' }}>无</span>
  }
  return (
    <Space size={[4, 4]} wrap>
      {items.map((m) => (
        <Tag key={m.menuId} color={color}>{m.name}</Tag>
      ))}
    </Space>
  )
}

function DiagnosePanel({ userList }: { userList: UserOption[] }) {
  const [diagUserId, setDiagUserId] = useState<number | undefined>()
  const [domains, setDomains] = useState<DomainItem[]>([])
  const [diagDomainId, setDiagDomainId] = useState<number | undefined>()
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagData, setDiagData] = useState<DiagnoseVO | null>(null)

  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const res = await fetch(`${API_ENDPOINTS.DOMAINS}?size=500`)
        const json = await res.json()
        if (json.code === 200) {
          setDomains(json.data?.records || json.data || [])
        }
      } catch {
        /* ignore */
      }
    }
    fetchDomains()
  }, [])

  const runDiagnose = useCallback(async () => {
    if (!diagUserId || !diagDomainId) return
    setDiagLoading(true)
    try {
      const res = await fetch(
        `${API_ENDPOINTS.PERMISSION_DIAGNOSE}?userId=${diagUserId}&domainId=${diagDomainId}`
      )
      const json = await res.json()
      if (json.code === 200) {
        setDiagData(json.data)
      } else {
        setDiagData(null)
      }
    } catch {
      setDiagData(null)
    } finally {
      setDiagLoading(false)
    }
  }, [diagUserId, diagDomainId])

  const diff = diagData?.diff
  const hasDiff =
    diff && (diff.onShelfNoQuota.length > 0 || diff.hasQuotaNoShelf.length > 0)

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small">
        <Space wrap>
          <span>选择用户：</span>
          <Select
            showSearch
            style={{ width: 280 }}
            placeholder="请选择用户"
            value={diagUserId}
            onChange={setDiagUserId}
            optionFilterProp="label"
            options={userList.map((u) => ({
              label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
              value: u.id,
            }))}
          />
          <span>选择域：</span>
          <Select
            showSearch
            style={{ width: 240 }}
            placeholder="请选择域"
            value={diagDomainId}
            onChange={setDiagDomainId}
            optionFilterProp="label"
            options={domains.map((d) => ({ label: d.domainName, value: d.id }))}
          />
          <CompanyButton
            type="primary"
            onClick={runDiagnose}
            disabled={!diagUserId || !diagDomainId || diagLoading}
            loading={diagLoading}
          >
            开始诊断
          </CompanyButton>
        </Space>
      </Card>

      {!diagData && !diagLoading && (
        <Card>
          <Empty description="选择用户和域，诊断「配了为什么看不到」" />
        </Card>
      )}

      {diagLoading && (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin tip="诊断中..." />
        </div>
      )}

      {diagData && !diagLoading && (
        <>
          {/* 结论 */}
          <Alert
            type={
              !diagData.gateCard.held ? 'error'
                : diagData.platform ? 'info'
                  : hasDiff ? 'warning'
                    : 'success'
            }
            showIcon
            message={
              !diagData.gateCard.held ? '无门禁卡，进不了这个域'
                : diagData.platform ? '平台超管：短路角色额度，域摆什么看什么'
                  : hasDiff ? '发现配置差异，部分菜单不可见'
                    : `双向配置一致，实际可见 ${diagData.visibleMenus.length} 个菜单`
            }
            description={diff?.message}
          />

          {/* 决策链路 */}
          <Card title="决策链路" size="small">
            <Descriptions column={3} size="small">
              <Descriptions.Item label="用户">
                {diagData.user.username}
                {diagData.user.userType === 'PLATFORM' && (
                  <Tag color="red" style={{ marginLeft: 8 }}>PLATFORM</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="域">{diagData.domain.name}</Descriptions.Item>
              <Descriptions.Item label="门禁卡">
                <Tag color={diagData.gateCard.held ? 'green' : 'red'}>
                  {diagData.gateCard.held ? '已持有' : '未持有'}
                </Tag>
                {!diagData.gateCard.held && (
                  <span style={{ color: 'rgba(0,0,0,0.45)', marginLeft: 8 }}>
                    先在用户管理页分配该域
                  </span>
                )}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 三栏：货架 / 额度 / 交集 */}
          <Row gutter={16}>
            <Col span={8}>
              <Card title={`域陈列·货架（${diagData.domainMenus.length}）`} size="small">
                <MenuTags items={diagData.domainMenus} color="blue" />
              </Card>
            </Col>
            <Col span={8}>
              <Card title={`角色额度·工牌（按角色聚合）`} size="small">
                {diagData.roleQuotas.length === 0 ? (
                  <span style={{ color: 'rgba(0,0,0,0.45)' }}>
                    无角色：先在用户管理页分配角色
                  </span>
                ) : (
                  diagData.roleQuotas.map((q) => (
                    <div key={q.roleId} style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>
                        {q.roleName}（{q.menus.length} 个菜单）
                      </div>
                      <MenuTags items={q.menus} color="cyan" />
                    </div>
                  ))
                )}
              </Card>
            </Col>
            <Col span={8}>
              <Card title={`实际可见·交集（${diagData.visibleMenus.length}）`} size="small">
                <MenuTags items={diagData.visibleMenus} color="green" />
              </Card>
            </Col>
          </Row>

          {/* 双向差异 */}
          <Card title="双向差异明细" size="small">
            <Row gutter={16}>
              <Col span={12}>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="red">有货没额度</Tag>
                  <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                    域摆了、角色没批 → 去角色管理页勾选菜单
                  </span>
                </div>
                <MenuTags items={diff?.onShelfNoQuota || []} color="red" />
              </Col>
              <Col span={12}>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="orange">有额度没货架</Tag>
                  <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                    角色批了、域没摆 → 去域管理页挂载菜单
                  </span>
                </div>
                <MenuTags items={diff?.hasQuotaNoShelf || []} color="orange" />
              </Col>
            </Row>
          </Card>
        </>
      )}
    </Space>
  )
}

// ==================== 数据预演（P2 批次 4：行条件注入模拟器） ====================

interface DataPreviewVO {
  userId: number
  deptId?: number
  domainId?: number
  tableName: string
  platformPass: boolean
  dataScope: number
  roles: { id: number; code: string; name: string; source: string }[]
  matchedRules: {
    id: number
    roleId: number
    tier?: string
    effect: string
    objectType: string
    objectValue?: string
    conditions?: string
  }[]
  condition: string | null
  totalRows: number
  visibleRows: number
  notes: string[]
}

const DATA_SCOPE_LABEL: Record<number, string> = {
  1: '全部',
  2: '自定义',
  3: '本部门',
  4: '本部门及以下',
  5: '仅本人',
}

const DATA_SCOPE_COLOR: Record<number, string> = {
  1: 'red', 2: 'gold', 3: 'green', 4: 'cyan', 5: 'default',
}

const PREVIEW_TABLE_OPTIONS = [
  { label: 'material_application（材料申请）', value: 'material_application' },
  { label: 'construction_application（施工申请）', value: 'construction_application' },
]

function DataPreviewPanel({ userList }: { userList: UserOption[] }) {
  const [pvUserId, setPvUserId] = useState<number | undefined>()
  const [pvDomainId, setPvDomainId] = useState<number | undefined>()
  const [pvTable, setPvTable] = useState('material_application')
  const [pvLoading, setPvLoading] = useState(false)
  const [pvData, setPvData] = useState<DataPreviewVO | null>(null)
  const [domains, setDomains] = useState<DomainItem[]>([])

  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const res = await fetch(`${API_ENDPOINTS.DOMAINS}?size=500`)
        const json = await res.json()
        if (json.code === 200) {
          setDomains(json.data?.records || json.data || [])
        }
      } catch {
        /* ignore */
      }
    }
    fetchDomains()
  }, [])

  const runPreview = useCallback(async () => {
    if (!pvUserId) return
    setPvLoading(true)
    try {
      const deptId = userList.find((u) => u.id === pvUserId)?.deptId
      const params = new URLSearchParams()
      params.set('userId', String(pvUserId))
      if (deptId) params.set('deptId', String(deptId))
      if (pvDomainId) params.set('domainId', String(pvDomainId))
      params.set('table', pvTable)
      const res = await fetch(`${API_ENDPOINTS.DATA_PERMISSION_PREVIEW}?${params.toString()}`)
      const json = await res.json()
      setPvData(json.code === 200 ? json.data : null)
    } catch {
      setPvData(null)
    } finally {
      setPvLoading(false)
    }
  }, [pvUserId, pvDomainId, pvTable, userList])

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card size="small">
        <Space wrap>
          <span>选择用户：</span>
          <Select
            showSearch
            style={{ width: 280 }}
            placeholder="请选择用户"
            value={pvUserId}
            onChange={setPvUserId}
            optionFilterProp="label"
            options={userList.map((u) => ({
              label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
              value: u.id,
            }))}
          />
          <span>模拟域：</span>
          <Select
            showSearch
            allowClear
            style={{ width: 240 }}
            placeholder="（无域上下文，不启用域边界）"
            value={pvDomainId}
            onChange={setPvDomainId}
            optionFilterProp="label"
            options={domains.map((d) => ({ label: d.domainName, value: d.id }))}
          />
          <span>目标表：</span>
          <Select
            style={{ width: 300 }}
            value={pvTable}
            onChange={setPvTable}
            options={PREVIEW_TABLE_OPTIONS}
          />
          <CompanyButton
            type="primary"
            onClick={runPreview}
            disabled={!pvUserId || pvLoading}
            loading={pvLoading}
          >
            预演
          </CompanyButton>
        </Space>
      </Card>

      {!pvData && !pvLoading && (
        <Card>
          <Empty description="选择用户与目标表后点击「预演」，模拟该用户在对应表上的行级数据权限" />
        </Card>
      )}

      {pvData && (
        <>
          <Card title="行条件模拟结果" size="small">
            <Descriptions column={3} size="small">
              <Descriptions.Item label="data_scope">
                {pvData.platformPass ? (
                  <Tag color="red">PLATFORM 直通</Tag>
                ) : (
                  <Tag color={DATA_SCOPE_COLOR[pvData.dataScope]}>
                    {pvData.dataScope}（{DATA_SCOPE_LABEL[pvData.dataScope]}）
                  </Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="模拟域">
                {pvData.domainId
                  ? `${domains.find((d) => d.id === pvData.domainId)?.domainName || pvData.domainId}（域边界生效）`
                  : '无域上下文'}
              </Descriptions.Item>
              <Descriptions.Item label="角色解析">
                <Space size={[4, 4]} wrap>
                  {pvData.roles.length === 0
                    ? <span style={{ color: 'rgba(0,0,0,0.45)' }}>无角色（按仅本人处理）</span>
                    : pvData.roles.map((r) => (
                      <Tag key={r.id} color={r.source === 'direct' ? 'blue' : 'purple'}>
                        {r.name}
                        {r.source === 'dept_grant' && '（部门挂）'}
                      </Tag>
                    ))}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="总行数（未删除）">{pvData.totalRows}</Descriptions.Item>
              <Descriptions.Item label="该用户可见">{pvData.visibleRows}</Descriptions.Item>
              <Descriptions.Item label="不可见">{pvData.totalRows - pvData.visibleRows}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title={`注入条件（${pvData.tableName}）`} size="small">
            {pvData.condition ? (
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  background: 'rgba(0,0,0,0.04)',
                  borderRadius: 6,
                  fontSize: 12,
                  lineHeight: 1.6,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                }}
              >
                WHERE {pvData.condition}
              </pre>
            ) : (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>未注入行条件：该用户对此表全量可见</span>
            )}
          </Card>

          <Card title="命中例外规则（sys_data_rule）" size="small">
            {pvData.matchedRules.length === 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>无</span>
            ) : (
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={pvData.matchedRules}
                columns={[
                  { title: 'ID', dataIndex: 'id', width: 60 },
                  {
                    title: '效果',
                    dataIndex: 'effect',
                    width: 90,
                    render: (v: string) => (
                      <Tag color={v === 'ALLOW' ? 'green' : 'red'}>{v}</Tag>
                    ),
                  },
                  {
                    title: '层级',
                    dataIndex: 'tier',
                    width: 90,
                    render: (v?: string) => v || '--',
                  },
                  {
                    title: '目标',
                    width: 220,
                    render: (_: unknown, r) =>
                      r.objectType === 'ALL' ? '全部表' : `${r.objectType}:${r.objectValue}`,
                  },
                  {
                    title: '条件（JSON）',
                    dataIndex: 'conditions',
                    render: (v?: string) => (
                      <code style={{ fontSize: 12 }}>{v || '--'}</code>
                    ),
                  },
                ]}
              />
            )}
          </Card>

          {pvData.notes.length > 0 && (
            <Alert
              type="info"
              showIcon
              message="预演说明"
              description={
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {pvData.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              }
            />
          )}
        </>
      )}
    </Space>
  )
}

function DetailPanel({
  menuTitle,
  userList,
  selectedUserId,
  loading,
  permissionData,
  onUserChange,
}: {
  menuTitle?: string
  userList: UserOption[]
  selectedUserId: number | undefined
  loading: boolean
  permissionData: PermissionData | null
  onUserChange: (userId: number) => void
}) {
  const rbac = permissionData?.rbac
  const dataScope = rbac?.dataScope
  const dataScopeColorMap: Record<number, string> = {
    1: 'red', 2: 'gold', 3: 'green', 4: 'cyan', 5: 'default',
  }

  return (
    <>
      <Card title={menuTitle || '权限查询'} style={{ marginBottom: 16 }}>
        <Space>
          <span>选择用户：</span>
          <Select
            showSearch
            style={{ width: 320 }}
            placeholder="请选择要查询的用户"
            value={selectedUserId}
            onChange={onUserChange}
            optionFilterProp="label"
            options={userList.map((u) => ({
              label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
              value: u.id,
            }))}
          />
        </Space>
      </Card>

      {loading && (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin tip="加载权限数据中..." />
        </div>
      )}

      {!loading && !permissionData && (
        <Card>
          <Empty description="请选择用户查看权限详情" />
        </Card>
      )}

      {!loading && permissionData && rbac && (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {/* 基础信息 */}
          <Card title="基础信息" size="small">
            <Descriptions column={3} size="small">
              <Descriptions.Item label="用户名">
                {permissionData.user.username}
              </Descriptions.Item>
              <Descriptions.Item label="姓名">
                {permissionData.user.realName || permissionData.user.nickname || '--'}
              </Descriptions.Item>
              <Descriptions.Item label="用户类型">
                {permissionData.user.userType === 'PLATFORM' ? (
                  <Tag color="red">PLATFORM（平台超管）</Tag>
                ) : (
                  <Tag>NORMAL（普通用户）</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="所属公司">
                {permissionData.rbac?.companyName || '--'}
              </Descriptions.Item>
              <Descriptions.Item label="所属部门">
                {permissionData.rbac?.deptName || permissionData.user.deptName || '--'}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 角色信息 */}
          <Card title="分配角色" size="small">
            {rbac.roles.length === 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>暂未分配角色</span>
            ) : (
              <Space size={[8, 8]} wrap>
                {rbac.roles.map((role) => (
                  <CompanyTag key={role.id} color="warning">
                    {role.roleName}（{role.roleCode}）
                  </CompanyTag>
                ))}
              </Space>
            )}
          </Card>

          {/* 数据范围 */}
          <Card title="数据范围" size="small">
            <Space direction="vertical" size={8}>
              <div>
                <Tag color={dataScopeColorMap[dataScope?.type || 5] || 'default'}>
                  {dataScope?.description || '未知'}
                </Tag>
              </div>
              {dataScope?.type === 2 && dataScope.deptNames && dataScope.deptNames.length > 0 && (
                <div>
                  <span style={{ color: 'rgba(0,0,0,0.45)', marginRight: 8 }}>可见部门：</span>
                  <Space size={[4, 4]} wrap>
                    {dataScope.deptNames.map((name, idx) => (
                      <Tag key={idx} color="blue">{name}</Tag>
                    ))}
                  </Space>
                </div>
              )}
            </Space>
          </Card>

          {/* 关联域 */}
          <Card title="关联域" size="small">
            {permissionData.domains.length === 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>暂未分配域</span>
            ) : (
              <Space size={[8, 8]} wrap>
                {permissionData.domains.map((domain) => (
                  <CompanyTag key={domain.id} color="processing">
                    {domain.domainName}
                  </CompanyTag>
                ))}
              </Space>
            )}
          </Card>

          {/* 菜单权限 */}
          <Card
            title={`菜单权限（${rbac.menus.length} 个根节点）`}
            size="small"
          >
            {rbac.menus.length === 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>暂无菜单权限</span>
            ) : (
              <Tree
                showLine
                defaultExpandAll
                treeData={buildTreeData(rbac.menus)}
              />
            )}
          </Card>

          {/* 按钮权限标识 */}
          <Card title={`按钮/接口权限标识（${rbac.permissions.length} 个）`} size="small">
            {rbac.permissions.length === 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.45)' }}>暂无按钮权限标识（现有菜单未配置 perms 字段）</span>
            ) : (
              <Space size={[4, 4]} wrap>
                {rbac.permissions.map((perm) => (
                  <Tag key={perm} color="purple" style={{ fontFamily: 'monospace' }}>
                    {perm}
                  </Tag>
                ))}
              </Space>
            )}
          </Card>
        </Space>
      )}
    </>
  )
}

// ==================== 主组件：Tabs（权限详情 + 差异诊断） ====================

export default function PermissionQuery() {
  const menuTitle = useMenuTitle()
  const [userList, setUserList] = useState<UserOption[]>([])
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>()
  const [loading, setLoading] = useState(false)
  const [permissionData, setPermissionData] = useState<PermissionData | null>(null)

  const fetchUserList = useCallback(async () => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_USERS}?size=1000`)
      const json = await res.json()
      if (json.code === 200) {
        const records = json.data?.records || json.data || []
        setUserList(records)
        if (records.length > 0) {
          setSelectedUserId(records[0].id)
        }
      }
    } catch {
      /* ignore */
    }
  }, [])

  const fetchPermissions = useCallback(async (userId: number) => {
    setLoading(true)
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_USERS}/${userId}/permissions`)
      const json = await res.json()
      if (json.code === 200) {
        setPermissionData(json.data)
      } else {
        setPermissionData(null)
      }
    } catch {
      setPermissionData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleUserChange = useCallback(
    (userId: number) => {
      setSelectedUserId(userId)
      fetchPermissions(userId)
    },
    [fetchPermissions]
  )

  useEffect(() => {
    fetchUserList()
  }, [fetchUserList])

  useEffect(() => {
    if (selectedUserId) {
      fetchPermissions(selectedUserId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId])

  const tabItems = [
    {
      key: 'detail',
      label: '权限详情',
      children: (
        <DetailPanel
          menuTitle={menuTitle ?? undefined}
          userList={userList}
          selectedUserId={selectedUserId}
          loading={loading}
          permissionData={permissionData}
          onUserChange={handleUserChange}
        />
      ),
    },
    {
      key: 'diagnose',
      label: '差异诊断（为什么看不到）',
      children: <DiagnosePanel userList={userList} />,
    },
    {
      key: 'data-preview',
      label: '数据预演（行权限模拟）',
      children: <DataPreviewPanel userList={userList} />,
    },
  ]

  return (
    <div style={{ padding: 16 }}>
      <Tabs defaultActiveKey="detail" items={tabItems} />
    </div>
  )
}
