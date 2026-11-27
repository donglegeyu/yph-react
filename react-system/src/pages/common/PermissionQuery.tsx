/* lint-ai-disable excessive-tags */
/* lint-ai-disable page-response-contract */
// 豁免原因：本页为权限诊断工具，标签用于枚举菜单/角色/权限标识等离散实体（非列表列装饰）；
// .list 是本项目后端 PageResult 返回结构，非 company-ui PageResponse 契约场景。
import { useCallback, useEffect, useState } from 'react'
import { Tag, Space, Row, Col, Form, theme } from 'antd'
import type { TreeDataNode } from 'antd'
import {
  CompanyAlert,
  CompanyButton,
  CompanyCard,
  CompanyDescriptions,
  CompanyEmpty,
  CompanyRadio,
  CompanySegmented,
  CompanySelect,
  CompanySpin,
  CompanyTable,
  CompanyTag,
  CompanyTree,
  CompanyTreeSelect,
  PageTitle,
  SectionTitle,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { useFillViewportHeight } from '@/hooks'
import './PermissionQuery.scss'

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
          <span style={{ color: 'var(--color-text-tertiary)', fontSize: 12 }}>
            [{m.menuCategory === 'M' ? '目录' : m.menuCategory === 'C' ? '菜单' : m.menuCategory === 'F' ? '按钮' : m.menuCategory}]
          </span>
        )}
      </Space>
    ),
    children: m.children && m.children.length > 0 ? buildTreeData(m.children) : undefined,
  }))
}

// ==================== 权限详情：三维度共享（用户 / 角色 / 部门） ====================

type DetailDimension = 'user' | 'role' | 'dept'

interface RoleOption {
  id: number
  roleName: string
  roleCode: string
  status?: number
}

interface DeptTreeItem {
  id: number
  deptName: string
  status?: number
  children?: DeptTreeItem[]
}

interface DeptSelectNode {
  title: string
  value: number
  children?: DeptSelectNode[]
}

interface RolePermissionData {
  roleId: number
  roleName: string
  roleCode: string
  status?: number
  type?: string
  menus: MenuNode[]
  permissions: string[]
  dataScope: DataScopeInfo
}

interface GrantedRoleSummary {
  id: number
  roleName: string
  roleCode: string
  status?: number
  dataScope?: number
  scopeDescription?: string
  menuCount?: number
  permCount?: number
  permissions: string[]
}

interface DeptPermissionData {
  deptId: number
  deptName: string
  deptCode?: string
  status?: number
  roles: GrantedRoleSummary[]
  menus: MenuNode[]
  permissions: string[]
  dataScope?: DataScopeInfo
}

const DATA_SCOPE_LABEL: Record<number, string> = {
  1: '全部',
  2: '自定义',
  3: '本部门',
  4: '本部门及以下',
  5: '仅本人',
}

const DATA_SCOPE_COLOR: Record<number, string> = {
  1: 'error', 2: 'warning', 3: 'success', 4: 'processing', 5: 'default',
}

/** 数据范围分区（三维度共用） */
function DataScopeSection({ dataScope }: { dataScope?: DataScopeInfo }) {
  const { token } = theme.useToken()
  const type = dataScope?.type
  return (
    <div>
      <SectionTitle title="数据范围" />
      <Space orientation="vertical" size={8}>
        <div>
          <Tag color={DATA_SCOPE_COLOR[type || 5] || 'default'}>
            {dataScope?.description || DATA_SCOPE_LABEL[type || 5] || '未知'}
          </Tag>
        </div>
        {type === 2 && dataScope?.deptNames && dataScope.deptNames.length > 0 && (
          <div>
            <span style={{ color: token.colorTextTertiary, marginRight: 8 }}>可见部门：</span>
            <Space size={[4, 4]} wrap>
              {dataScope.deptNames.map((name, idx) => (
                <Tag key={idx} color="processing">{name}</Tag>
              ))}
            </Space>
          </div>
        )}
      </Space>
    </div>
  )
}

/** 菜单权限树分区（三维度共用） */
function MenuTreeSection({ menus, title = '菜单权限' }: { menus: MenuNode[]; title?: string }) {
  return (
    <div>
      <SectionTitle title={title} />
      {menus.length === 0 ? (
        <span style={{ color: 'var(--color-text-tertiary)' }}>暂无菜单权限</span>
      ) : (
        <CompanyTree showLine defaultExpandAll treeData={buildTreeData(menus)} />
      )}
    </div>
  )
}

/** 按钮/接口权限标识分区（三维度共用） */
function PermsSection({ perms, title = '按钮/接口权限标识' }: { perms: string[]; title?: string }) {
  return (
    <div>
      <SectionTitle title={title} />
      {perms.length === 0 ? (
        <span style={{ color: 'var(--color-text-tertiary)' }}>暂无按钮权限标识（现有菜单未配置 perms 字段）</span>
      ) : (
        <Space size={[4, 4]} wrap>
          {perms.map((perm) => (
            <Tag key={perm} color="default" style={{ fontFamily: 'monospace' }}>
              {perm}
            </Tag>
          ))}
        </Space>
      )}
    </div>
  )
}

function buildDeptSelectData(items: DeptTreeItem[]): DeptSelectNode[] {
  return items.map((d) => ({
    title: d.deptName,
    value: d.id,
    children: d.children && d.children.length > 0 ? buildDeptSelectData(d.children) : undefined,
  }))
}

/** 用户维度视图：基础信息 + 分配角色 + 数据范围 + 关联域 + 菜单树 + 权限标识（SectionTitle 分区，与排查/模拟页签一致） */
function UserPermissionView({ data }: { data: PermissionData }) {
  const { token } = theme.useToken()
  const rbac = data.rbac
  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <div>
        <SectionTitle title="基础信息" />
        <CompanyDescriptions column={3} size="small">
          <CompanyDescriptions.Item label="用户名">
            {data.user.username}
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="姓名">
            {data.user.realName || data.user.nickname || '--'}
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="用户类型">
            {data.user.userType === 'PLATFORM' ? (
              <Tag color="error">PLATFORM（平台超管）</Tag>
            ) : (
              <Tag>NORMAL（普通用户）</Tag>
            )}
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="所属公司">
            {rbac?.companyName || '--'}
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="所属部门">
            {rbac?.deptName || data.user.deptName || '--'}
          </CompanyDescriptions.Item>
        </CompanyDescriptions>
      </div>

      <div>
        <SectionTitle title="分配角色" />
        {rbac.roles.length === 0 ? (
          <span style={{ color: token.colorTextTertiary }}>暂未分配角色</span>
        ) : (
          <Space size={[8, 8]} wrap>
            {rbac.roles.map((role) => (
              <CompanyTag key={role.id} color="warning">
                {role.roleName}（{role.roleCode}）
              </CompanyTag>
            ))}
          </Space>
        )}
      </div>

      <DataScopeSection dataScope={rbac.dataScope} />

      <div>
        <SectionTitle title="关联域" />
        {data.domains.length === 0 ? (
          <span style={{ color: token.colorTextTertiary }}>暂未分配域</span>
        ) : (
          <Space size={[8, 8]} wrap>
            {data.domains.map((domain) => (
              <CompanyTag key={domain.id} color="processing">
                {domain.domainName}
              </CompanyTag>
            ))}
          </Space>
        )}
      </div>

      <MenuTreeSection menus={rbac.menus} />
      <PermsSection perms={rbac.permissions} />
    </Space>
  )
}

/** 角色维度视图：角色信息 + 数据范围 + 菜单树 + 权限标识（SectionTitle 分区，与排查/模拟页签一致） */
function RolePermissionView({ data }: { data: RolePermissionData }) {
  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <div>
        <SectionTitle title="基础信息" />
        <CompanyDescriptions column={3} size="small">
          <CompanyDescriptions.Item label="角色名称">{data.roleName}</CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="角色编码">
            <Tag style={{ fontFamily: 'monospace' }}>{data.roleCode}</Tag>
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="角色类型">
            {data.type === 'SYSTEM' ? '系统内置' : '业务角色'}
          </CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="状态">
            <Tag color={data.status === 1 ? 'success' : 'default'}>{data.status === 1 ? '启用' : '停用'}</Tag>
          </CompanyDescriptions.Item>
        </CompanyDescriptions>
      </div>
      <DataScopeSection dataScope={data.dataScope} />
      <MenuTreeSection menus={data.menus} />
      <PermsSection perms={data.permissions} />
    </Space>
  )
}

/** 部门维度视图：部门被授予的角色（sys_grant DEPT）及聚合权限（SectionTitle 分区，与排查/模拟页签一致） */
function DeptPermissionView({ data }: { data: DeptPermissionData }) {
  const { token } = theme.useToken()
  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <div>
        <SectionTitle title="基础信息" />
        <CompanyDescriptions column={3} size="small">
          <CompanyDescriptions.Item label="部门名称">{data.deptName}</CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="部门编码">{data.deptCode || '--'}</CompanyDescriptions.Item>
          <CompanyDescriptions.Item label="状态">
            <Tag color={data.status === 1 ? 'success' : 'default'}>{data.status === 1 ? '启用' : '停用'}</Tag>
          </CompanyDescriptions.Item>
        </CompanyDescriptions>
      </div>

      {data.dataScope && <DataScopeSection dataScope={data.dataScope} />}

      <div>
        <SectionTitle title={`授权角色（${data.roles.length} 个）`} />
        {data.roles.length === 0 ? (
          <span style={{ color: token.colorTextTertiary }}>
            该部门未挂角色：到「部门挂角色」授权页配置后这里即可看到
          </span>
        ) : (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            {data.roles.map((r) => (
              <div key={r.id}>
                <Space size={8} wrap style={{ marginBottom: 4 }}>
                  <CompanyTag color="warning">{r.roleName}（{r.roleCode}）</CompanyTag>
                  <Tag color={DATA_SCOPE_COLOR[r.dataScope || 5] || 'default'}>{r.scopeDescription || '未知'}</Tag>
                  <span style={{ color: token.colorTextTertiary, fontSize: 12 }}>
                    {r.menuCount ?? 0} 个菜单 · {r.permCount ?? 0} 个权限标识
                  </span>
                </Space>
                {r.permissions.length > 0 && (
                  <Space size={[4, 4]} wrap>
                    {r.permissions.map((perm) => (
                      <Tag key={perm} color="default" style={{ fontFamily: 'monospace' }}>{perm}</Tag>
                    ))}
                  </Space>
                )}
              </div>
            ))}
          </Space>
        )}
      </div>

      <MenuTreeSection menus={data.menus} title="聚合菜单权限" />
      <PermsSection perms={data.permissions} title="聚合权限标识" />
    </Space>
  )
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
  const { token } = theme.useToken()
  if (items.length === 0) {
    return <span style={{ color: token.colorTextTertiary }}>无</span>
  }
  return (
    <Space size={[4, 4]} wrap>
      {items.map((m) => (
        <Tag key={m.menuId} color={color}>{m.name}</Tag>
      ))}
    </Space>
  )
}

/** 三个功能页签的切换键（原 CompanyTabs nav 迁移至左侧面板 Segmented） */
type PermissionTabKey = 'detail' | 'diagnose' | 'data-preview'

const PERMISSION_TAB_OPTIONS: { label: string; value: PermissionTabKey }[] = [
  { label: '权限详情', value: 'detail' },
  { label: '权限排查', value: 'diagnose' },
  { label: '数据模拟', value: 'data-preview' },
]

// 空状态卡：撑满右区高度，Empty 上下左右居中
const EMPTY_CARD = {
  variant: 'borderless',
  style: { boxShadow: 'none', height: '100%' },
  styles: {
    body: {
      padding: '12px 16px',
      height: '100%',
      boxSizing: 'border-box',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    },
  },
} as const

function DiagnosePanel({
  userList,
  activeTab,
  onSwitch,
}: {
  userList: UserOption[]
  activeTab: PermissionTabKey
  onSwitch: (key: PermissionTabKey) => void
}) {
  const { token } = theme.useToken()
  const { ref: diagRowRef, minHeight: diagRowMinHeight } = useFillViewportHeight<HTMLDivElement>(0, activeTab)
  const [diagUserId, setDiagUserId] = useState<number | undefined>()
  const [domains, setDomains] = useState<DomainItem[]>([])
  const [diagDomainId, setDiagDomainId] = useState<number | undefined>()
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagData, setDiagData] = useState<DiagnoseVO | null>(null)

  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const res = await fetch(`${API_ENDPOINTS.DOMAINS}?pageSize=500`)
        const json = await res.json()
        if (json.code === 200) {
          setDomains(json.data?.list || json.data || [])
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
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div ref={diagRowRef} style={{ display: 'flex', gap: 12, minHeight: diagRowMinHeight }}>
        <CompanyCard
          size="small"
          variant="borderless"
          style={{
            width: 300,
            flexShrink: 0,
            boxShadow: 'none',
            minHeight: diagRowMinHeight,
            position: 'sticky',
            top: 0,
            alignSelf: 'flex-start',
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          }}
        >
          <CompanySegmented
            block
            style={{ marginBottom: 16 }}
            options={PERMISSION_TAB_OPTIONS}
            value={activeTab}
            onChange={(v) => onSwitch(v as PermissionTabKey)}
          />
          <Form layout="vertical">
            <Form.Item label="选择用户" style={{ marginBottom: 16 }}>
              <CompanySelect
                showSearch
                style={{ width: '100%' }}
                placeholder="请选择用户"
                value={diagUserId}
                onChange={setDiagUserId}
                optionFilterProp="label"
                options={userList.map((u) => ({
                  label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
                  value: u.id,
                }))}
              />
            </Form.Item>
            <Form.Item label="选择域" style={{ marginBottom: 16 }}>
              <CompanySelect
                showSearch
                style={{ width: '100%' }}
                placeholder="请选择域"
                value={diagDomainId}
                onChange={setDiagDomainId}
                optionFilterProp="label"
                options={domains.map((d) => ({ label: d.domainName, value: d.id }))}
              />
            </Form.Item>
            <Form.Item style={{ marginTop: 24, marginBottom: 0 }}>
              <CompanyButton
                type="primary"
                style={{ width: '100%' }}
                onClick={runDiagnose}
                disabled={!diagUserId || !diagDomainId || diagLoading}
                loading={diagLoading}
              >
                开始模拟
              </CompanyButton>
            </Form.Item>
          </Form>
        </CompanyCard>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            background: 'var(--color-bg-container)',
            borderTopLeftRadius: token.borderRadiusLG,
            borderTopRightRadius: token.borderRadiusLG,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            padding: '12px 16px',
          }}
        >

      {!diagData && !diagLoading && (
        <CompanyCard {...EMPTY_CARD}>
          <CompanyEmpty description="选择用户和域，诊断「配了为什么看不到」" />
        </CompanyCard>
      )}

      {diagLoading && (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <CompanySpin tip="诊断中..." />
        </div>
      )}

      {diagData && !diagLoading && (
        <Space orientation="vertical" size={24} style={{ width: '100%' }}>
          {/* 结论 */}
          <CompanyAlert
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
          <div>
            <SectionTitle title="决策链路" />
            <CompanyDescriptions column={3} size="small">
              <CompanyDescriptions.Item label="用户">
                {diagData.user.username}
                {diagData.user.userType === 'PLATFORM' && (
                  <Tag color="error" style={{ marginLeft: 8 }}>PLATFORM</Tag>
                )}
              </CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="域">{diagData.domain.name}</CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="门禁卡">
                <Tag color={diagData.gateCard.held ? 'success' : 'error'}>
                  {diagData.gateCard.held ? '已持有' : '未持有'}
                </Tag>
                {!diagData.gateCard.held && (
                  <span style={{ color: token.colorTextTertiary, marginLeft: 8 }}>
                    先在用户管理页分配该域
                  </span>
                )}
              </CompanyDescriptions.Item>
            </CompanyDescriptions>
          </div>

          {/* 三栏：货架 / 额度 / 交集 */}
          <Row gutter={16}>
            <Col span={8}>
              <div>
                <SectionTitle title={`域陈列·货架（${diagData.domainMenus.length}）`} />
                <MenuTags items={diagData.domainMenus} color="processing" />
              </div>
            </Col>
            <Col span={8}>
              <div>
                <SectionTitle title={`角色额度·工牌（按角色聚合）`} />
                {diagData.roleQuotas.length === 0 ? (
                  <span style={{ color: token.colorTextTertiary }}>
                    无角色：先在用户管理页分配角色
                  </span>
                ) : (
                  diagData.roleQuotas.map((q) => (
                    <div key={q.roleId} style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 12, color: token.colorTextTertiary, marginBottom: 4 }}>
                        {q.roleName}（{q.menus.length} 个菜单）
                      </div>
                      <MenuTags items={q.menus} color="processing" />
                    </div>
                  ))
                )}
              </div>
            </Col>
            <Col span={8}>
              <div>
                <SectionTitle title={`实际可见·交集（${diagData.visibleMenus.length}）`} />
                <MenuTags items={diagData.visibleMenus} color="success" />
              </div>
            </Col>
          </Row>

          {/* 双向差异 */}
          <div>
            <SectionTitle title="双向差异明细" />
            <Row gutter={16}>
              <Col span={12}>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="error">有货没额度</Tag>
                  <span style={{ color: token.colorTextTertiary, fontSize: 12 }}>
                    域摆了、角色没批 → 去角色管理页勾选菜单
                  </span>
                </div>
                <MenuTags items={diff?.onShelfNoQuota || []} color="error" />
              </Col>
              <Col span={12}>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="warning">有额度没货架</Tag>
                  <span style={{ color: token.colorTextTertiary, fontSize: 12 }}>
                    角色批了、域没摆 → 去域管理页挂载菜单
                  </span>
                </div>
                <MenuTags items={diff?.hasQuotaNoShelf || []} color="warning" />
              </Col>
            </Row>
          </div>
        </Space>
      )}
        </div>
      </div>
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

const PREVIEW_TABLE_OPTIONS = [
  { label: 'material_application（材料申请）', value: 'material_application' },
  { label: 'construction_application（施工申请）', value: 'construction_application' },
]

function DataPreviewPanel({
  userList,
  activeTab,
  onSwitch,
}: {
  userList: UserOption[]
  activeTab: PermissionTabKey
  onSwitch: (key: PermissionTabKey) => void
}) {
  const { token } = theme.useToken()
  const { ref: pvRowRef, minHeight: pvRowMinHeight } = useFillViewportHeight<HTMLDivElement>(0, activeTab)
  const [pvUserId, setPvUserId] = useState<number | undefined>()
  const [pvDomainId, setPvDomainId] = useState<number | undefined>()
  const [pvTable, setPvTable] = useState('material_application')
  const [pvLoading, setPvLoading] = useState(false)
  const [pvData, setPvData] = useState<DataPreviewVO | null>(null)
  const [domains, setDomains] = useState<DomainItem[]>([])

  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const res = await fetch(`${API_ENDPOINTS.DOMAINS}?pageSize=500`)
        const json = await res.json()
        if (json.code === 200) {
          setDomains(json.data?.list || json.data || [])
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
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div ref={pvRowRef} style={{ display: 'flex', gap: 12, minHeight: pvRowMinHeight }}>
        <CompanyCard
          size="small"
          variant="borderless"
          style={{
            width: 300,
            flexShrink: 0,
            boxShadow: 'none',
            minHeight: pvRowMinHeight,
            position: 'sticky',
            top: 0,
            alignSelf: 'flex-start',
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          }}
        >
          <CompanySegmented
            block
            style={{ marginBottom: 16 }}
            options={PERMISSION_TAB_OPTIONS}
            value={activeTab}
            onChange={(v) => onSwitch(v as PermissionTabKey)}
          />
          <Form layout="vertical">
            <Form.Item label="选择用户" style={{ marginBottom: 16 }}>
              <CompanySelect
                showSearch
                style={{ width: '100%' }}
                placeholder="请选择用户"
                value={pvUserId}
                onChange={setPvUserId}
                optionFilterProp="label"
                options={userList.map((u) => ({
                  label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
                  value: u.id,
                }))}
              />
            </Form.Item>
            <Form.Item label="模拟域" style={{ marginBottom: 16 }}>
              <CompanySelect
                showSearch
                allowClear
                style={{ width: '100%' }}
                placeholder="（无域上下文，不启用域边界）"
                value={pvDomainId}
                onChange={setPvDomainId}
                optionFilterProp="label"
                options={domains.map((d) => ({ label: d.domainName, value: d.id }))}
              />
            </Form.Item>
            <Form.Item label="目标表" style={{ marginBottom: 16 }}>
              <CompanySelect
                style={{ width: '100%' }}
                value={pvTable}
                onChange={setPvTable}
                options={PREVIEW_TABLE_OPTIONS}
              />
            </Form.Item>
            <Form.Item style={{ marginTop: 24, marginBottom: 0 }}>
              <CompanyButton
                type="primary"
                style={{ width: '100%' }}
                onClick={runPreview}
                disabled={!pvUserId || pvLoading}
                loading={pvLoading}
              >
                开始模拟
              </CompanyButton>
            </Form.Item>
          </Form>
        </CompanyCard>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            background: 'var(--color-bg-container)',
            borderTopLeftRadius: token.borderRadiusLG,
            borderTopRightRadius: token.borderRadiusLG,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            padding: '12px 16px',
          }}
        >

      {!pvData && !pvLoading && (
        <CompanyCard {...EMPTY_CARD}>
          <CompanyEmpty description="选择用户和目标表，点击「开始模拟」，看他在这张表上能查到哪些数据" />
        </CompanyCard>
      )}

      {pvData && (
        <Space orientation="vertical" size={24} style={{ width: '100%' }}>
          <div>
            <SectionTitle title="行条件模拟结果" />
            <CompanyDescriptions column={3} size="small">
              <CompanyDescriptions.Item label="data_scope">
                {pvData.platformPass ? (
                  <Tag color="error">PLATFORM 直通</Tag>
                ) : (
                  <Tag color={DATA_SCOPE_COLOR[pvData.dataScope]}>
                    {pvData.dataScope}（{DATA_SCOPE_LABEL[pvData.dataScope]}）
                  </Tag>
                )}
              </CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="模拟域">
                {pvData.domainId
                  ? `${domains.find((d) => d.id === pvData.domainId)?.domainName || pvData.domainId}（域边界生效）`
                  : '无域上下文'}
              </CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="角色解析">
                <Space size={[4, 4]} wrap>
                  {pvData.roles.length === 0
                    ? <span style={{ color: token.colorTextTertiary }}>无角色（按仅本人处理）</span>
                    : pvData.roles.map((r) => (
                      <Tag key={r.id} color={r.source === 'direct' ? 'processing' : 'default'}>
                        {r.name}
                        {r.source === 'dept_grant' && '（部门挂）'}
                      </Tag>
                    ))}
                </Space>
              </CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="总行数（未删除）">{pvData.totalRows}</CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="该用户可见">{pvData.visibleRows}</CompanyDescriptions.Item>
              <CompanyDescriptions.Item label="不可见">{pvData.totalRows - pvData.visibleRows}</CompanyDescriptions.Item>
            </CompanyDescriptions>
          </div>

          <div>
            <SectionTitle title={`注入条件（${pvData.tableName}）`} />
            {pvData.condition ? (
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  background: token.colorFillQuaternary,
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
              <span style={{ color: token.colorTextTertiary }}>未注入行条件：该用户对此表全量可见</span>
            )}
          </div>

          <div>
            <SectionTitle title="命中例外规则（sys_data_rule）" />
            {pvData.matchedRules.length === 0 ? (
              <span style={{ color: token.colorTextTertiary }}>无</span>
            ) : (
              <CompanyTable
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
                      <Tag color={v === 'ALLOW' ? 'success' : 'error'}>{v}</Tag>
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
          </div>

          {pvData.notes.length > 0 && (
            <CompanyAlert
              type="info"
              showIcon
              message="模拟说明"
              description={
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {pvData.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              }
            />
          )}
        </Space>
      )}
        </div>
      </div>
    </Space>
  )
}

const DIMENSION_EMPTY: Record<DetailDimension, string> = {
  user: '请选择用户查看权限详情',
  role: '请选择角色查看权限详情',
  dept: '请选择部门查看权限详情',
}

function DetailPanel({
  userList,
  selectedUserId,
  loading,
  permissionData,
  onUserChange,
  activeTab,
  onSwitch,
}: {
  userList: UserOption[]
  selectedUserId: number | undefined
  loading: boolean
  permissionData: PermissionData | null
  onUserChange: (userId: number) => void
  activeTab: PermissionTabKey
  onSwitch: (key: PermissionTabKey) => void
}) {
  const { ref: detailRowRef, minHeight: detailRowMinHeight } = useFillViewportHeight<HTMLDivElement>(0, activeTab)
  const { token } = theme.useToken()

  // 三维度并列：用户（现状）/ 角色 / 部门（部门被授予的角色）
  const [dimension, setDimension] = useState<DetailDimension>('user')
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([])
  const [deptTree, setDeptTree] = useState<DeptTreeItem[]>([])
  const [selectedRoleId, setSelectedRoleId] = useState<number | undefined>()
  const [selectedDeptId, setSelectedDeptId] = useState<number | undefined>()
  const [roleData, setRoleData] = useState<RolePermissionData | null>(null)
  const [deptData, setDeptData] = useState<DeptPermissionData | null>(null)
  const [dimLoading, setDimLoading] = useState(false)

  // 角色下拉 / 部门树按需懒加载（首次切到对应维度时拉取）
  useEffect(() => {
    if (dimension === 'role' && roleOptions.length === 0) {
      fetch(`${API_ENDPOINTS.SYS_ROLES}/all`)
        .then((res) => res.json())
        .then((json) => {
          if (json.code === 200) setRoleOptions(json.data || [])
        })
        .catch(() => {})
    }
    if (dimension === 'dept' && deptTree.length === 0) {
      fetch(API_ENDPOINTS.SYS_DEPTS)
        .then((res) => res.json())
        .then((json) => {
          if (json.code === 200) setDeptTree(json.data || [])
        })
        .catch(() => {})
    }
  }, [dimension, roleOptions.length, deptTree.length])

  const fetchRolePermissions = useCallback(async (roleId: number) => {
    setDimLoading(true)
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_ROLES}/${roleId}/permissions`)
      const json = await res.json()
      setRoleData(json.code === 200 ? json.data : null)
    } catch {
      setRoleData(null)
    } finally {
      setDimLoading(false)
    }
  }, [])

  const fetchDeptPermissions = useCallback(async (deptId: number) => {
    setDimLoading(true)
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_DEPTS}/${deptId}/permissions`)
      const json = await res.json()
      setDeptData(json.code === 200 ? json.data : null)
    } catch {
      setDeptData(null)
    } finally {
      setDimLoading(false)
    }
  }, [])

  const busy = loading || dimLoading
  const showEmpty =
    !busy &&
    ((dimension === 'user' && !permissionData) ||
      (dimension === 'role' && (!selectedRoleId || !roleData)) ||
      (dimension === 'dept' && (!selectedDeptId || !deptData)))

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div ref={detailRowRef} style={{ display: 'flex', gap: 12, minHeight: detailRowMinHeight }}>
        <CompanyCard
          size="small"
          variant="borderless"
          style={{
            width: 300,
            flexShrink: 0,
            minHeight: detailRowMinHeight,
            position: 'sticky',
            top: 0,
            alignSelf: 'flex-start',
            boxShadow: 'none',
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          }}
        >
          <CompanySegmented
            block
            style={{ marginBottom: 16 }}
            options={PERMISSION_TAB_OPTIONS}
            value={activeTab}
            onChange={(v) => onSwitch(v as PermissionTabKey)}
          />
          <Form layout="vertical">
            <Form.Item label="查询维度" style={{ marginBottom: 16 }}>
              <CompanyRadio.Group
                value={dimension}
                onChange={(e) => setDimension(e.target.value as DetailDimension)}
                options={[
                  { label: '用户', value: 'user' },
                  { label: '角色', value: 'role' },
                  { label: '部门', value: 'dept' },
                ]}
              />
            </Form.Item>
            {dimension === 'user' && (
              <Form.Item label="选择用户" style={{ marginBottom: 0 }}>
                <CompanySelect
                  showSearch
                  style={{ width: '100%' }}
                  placeholder="请选择要查询的用户"
                  value={selectedUserId}
                  onChange={onUserChange}
                  optionFilterProp="label"
                  options={userList.map((u) => ({
                    label: `${u.username}${u.realName ? `（${u.realName}）` : ''}`,
                    value: u.id,
                  }))}
                />
              </Form.Item>
            )}
            {dimension === 'role' && (
              <Form.Item label="选择角色" style={{ marginBottom: 0 }}>
                <CompanySelect
                  showSearch
                  style={{ width: '100%' }}
                  placeholder="请选择要查询的角色"
                  value={selectedRoleId}
                  onChange={(roleId: number) => {
                    setSelectedRoleId(roleId)
                    fetchRolePermissions(roleId)
                  }}
                  optionFilterProp="label"
                  options={roleOptions.map((r) => ({
                    label: `${r.roleName}（${r.roleCode}）`,
                    value: r.id,
                  }))}
                />
              </Form.Item>
            )}
            {dimension === 'dept' && (
              <Form.Item label="选择部门" style={{ marginBottom: 0 }}>
                <CompanyTreeSelect
                  showSearch
                  style={{ width: '100%' }}
                  placeholder="请选择要查询的部门"
                  value={selectedDeptId}
                  onChange={(v) => {
                    const deptId = v == null ? undefined : Number(v)
                    setSelectedDeptId(deptId)
                    if (deptId != null) fetchDeptPermissions(deptId)
                  }}
                  treeNodeFilterProp="title"
                  treeDefaultExpandAll
                  allowClear
                  treeData={buildDeptSelectData(deptTree)}
                />
              </Form.Item>
            )}
          </Form>
        </CompanyCard>

        {/* 右区容器：白底 + 顶部圆角 + 统一内边距，与排查/模拟页签同构 */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: detailRowMinHeight,
            background: 'var(--color-bg-container)',
            borderTopLeftRadius: token.borderRadiusLG,
            borderTopRightRadius: token.borderRadiusLG,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            padding: '12px 16px',
            ...(showEmpty || busy
              ? { display: 'flex', alignItems: 'center', justifyContent: 'center' }
              : {}),
          }}
        >
          {busy ? (
            <div style={{ textAlign: 'center', padding: 60 }}>
              <CompanySpin tip="加载权限数据中..." />
            </div>
          ) : showEmpty ? (
            <CompanyEmpty description={DIMENSION_EMPTY[dimension]} />
          ) : dimension === 'user' && permissionData ? (
            <UserPermissionView data={permissionData} />
          ) : dimension === 'role' && roleData ? (
            <RolePermissionView data={roleData} />
          ) : dimension === 'dept' && deptData ? (
            <DeptPermissionView data={deptData} />
          ) : null}
        </div>
      </div>
    </Space>
  )
}

// ==================== 主组件：左侧面板 Segmented 切换三个功能面板 ====================

export function PermissionQuery() {
  const [userList, setUserList] = useState<UserOption[]>([])
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>()
  const [loading, setLoading] = useState(false)
  const [permissionData, setPermissionData] = useState<PermissionData | null>(null)
  const [activeKey, setActiveKey] = useState<PermissionTabKey>('detail')
  // 懒挂载：面板首次激活才挂载，之后保留（display:none 切换，与原 CompanyTabs 行为一致）
  const [mountedKeys, setMountedKeys] = useState<Record<PermissionTabKey, boolean>>({
    detail: true,
    diagnose: false,
    'data-preview': false,
  })

  const switchTab = useCallback((key: PermissionTabKey) => {
    setActiveKey(key)
    setMountedKeys((m) => (m[key] ? m : { ...m, [key]: true }))
  }, [])

  const fetchUserList = useCallback(async () => {
    try {
      const res = await fetch(`${API_ENDPOINTS.SYS_USERS}?pageSize=1000`)
      const json = await res.json()
      if (json.code === 200) {
        const records = json.data?.list || json.data || []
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

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 12px 0',
        overflow: 'hidden',
      }}
    >
      <div style={{ flexShrink: 0 }}>
        <PageTitle title="权限查询" />
      </div>
      {/* 滚动区（对齐组件库 DetailPageTemplate 的 .dpt-scroll 模式）：标题固定不滚，内容在内部滚动 */}
      <div
        className="permission-query-scroll"
        style={{ flex: 1, minHeight: 0, overflowX: 'hidden', overflowY: 'auto' }}
      >
      {mountedKeys.detail && (
        <div style={{ display: activeKey === 'detail' ? 'block' : 'none' }}>
          <DetailPanel
            userList={userList}
            selectedUserId={selectedUserId}
            loading={loading}
            permissionData={permissionData}
            onUserChange={handleUserChange}
            activeTab={activeKey}
            onSwitch={switchTab}
          />
        </div>
      )}
      {mountedKeys.diagnose && (
        <div style={{ display: activeKey === 'diagnose' ? 'block' : 'none' }}>
          <DiagnosePanel userList={userList} activeTab={activeKey} onSwitch={switchTab} />
        </div>
      )}
      {mountedKeys['data-preview'] && (
        <div style={{ display: activeKey === 'data-preview' ? 'block' : 'none' }}>
          <DataPreviewPanel userList={userList} activeTab={activeKey} onSwitch={switchTab} />
        </div>
      )}
      </div>
    </div>
  )
}
