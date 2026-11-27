import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { Tag } from 'antd'
import {
  ActionCell,
  CompanyButton,
  CompanyMessage,
  SmartListTemplate,
  type ActionButton,
  type ColumnField,
  type FieldDefinition,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { get, put, del } from '@/utils/request'
import { useMenuTitle } from '@/hooks'

/** 后端 PurchaseApplicationVO（列表接口不返回 details/attachments 子表字段） */
interface PurchaseApplyRecord {
  [key: string]: unknown
  id: number
  applicationNo: string
  name: string
  status: string
  companyName: string
  budgetAmount: number | null
  createTime: string
  updateTime: string
  purchaseType: string
  purchaseMode: string
  departmentName: string
  applicantAccount: string
  applicant: string
  lastModifiedByAccount: string
}

interface PurchasePageData {
  list: PurchaseApplyRecord[]
  total: number
  pageNum: number
  pageSize: number
}

const PURCHASE_MODE_MAP: Record<string, string> = {
  inquiry: '询价采购',
  bidding: '竞价采购',
  framework: '框架协议',
  direct: '直接采购',
}

const STATUS_MAP: Record<string, { text: string; color: string }> = {
  draft: { text: '草稿', color: 'default' },
  pending: { text: '待审批', color: 'processing' },
  approved: { text: '已通过', color: 'success' },
  rejected: { text: '已驳回', color: 'error' },
  invalid: { text: '已作废', color: 'default' },
}

// 筛选 + 列定义合一：带 type 的进筛选区，纯列字段 hideInFilter
const fields: FieldDefinition[] = [
  { key: 'applicationNo', label: '申请单编号', type: 'input', width: 150 },
  { key: 'name', label: '采购申请名称', type: 'input', width: 180 },
  {
    key: 'status',
    label: '申请单状态',
    type: 'select',
    width: 110,
    options: [
      { label: '全部', value: '' },
      { label: '草稿', value: 'draft' },
      { label: '待审批', value: 'pending' },
      { label: '已通过', value: 'approved' },
      { label: '已驳回', value: 'rejected' },
      { label: '已作废', value: 'invalid' },
    ],
  },
  { key: 'companyName', label: '项目所属公司', hideInFilter: true, width: 190 },
  { key: 'budgetAmount', label: '预算含税总金额（元）', hideInFilter: true, width: 160 },
  { key: 'createTime', label: '创建时间', type: 'daterange', width: 180 },
  { key: 'purchaseType', label: '采购类型', type: 'input', width: 120 },
  {
    key: 'purchaseMode',
    label: '采购模式',
    type: 'select',
    width: 110,
    options: [
      { label: '全部', value: '' },
      { label: '询价采购', value: 'inquiry' },
      { label: '竞价采购', value: 'bidding' },
      { label: '框架协议', value: 'framework' },
      { label: '直接采购', value: 'direct' },
    ],
  },
  { key: 'departmentName', label: '项目所属部门', hideInFilter: true, width: 130 },
  { key: 'applicantAccount', label: '申请人账号', hideInFilter: true, width: 120 },
  { key: 'applicant', label: '申请人', hideInFilter: true, width: 100 },
  { key: 'lastModifiedByAccount', label: '最后修改人账号', hideInFilter: true, width: 130 },
  { key: 'updateTime', label: '最后修改时间', hideInFilter: true, width: 180 },
  { key: 'action', label: '操作', hideInFilter: true, width: 170, fixed: 'right' },
]

const defaultColumnFields: ColumnField[] = [
  { key: 'applicationNo', label: '申请单编号', visible: true, width: 150 },
  { key: 'name', label: '采购申请名称', visible: true, width: 180 },
  { key: 'status', label: '申请单状态', visible: true, width: 110 },
  { key: 'companyName', label: '项目所属公司', visible: true, width: 190 },
  { key: 'budgetAmount', label: '预算含税总金额（元）', visible: true, width: 160 },
  { key: 'createTime', label: '创建时间', visible: true, width: 180 },
  { key: 'purchaseType', label: '采购类型', visible: true, width: 120 },
  { key: 'purchaseMode', label: '采购模式', visible: true, width: 110 },
  { key: 'departmentName', label: '项目所属部门', visible: true, width: 130 },
  { key: 'applicantAccount', label: '申请人账号', visible: true, width: 120 },
  { key: 'applicant', label: '申请人', visible: true, width: 100 },
  { key: 'lastModifiedByAccount', label: '最后修改人账号', visible: true, width: 130 },
  { key: 'updateTime', label: '最后修改时间', visible: true, width: 180 },
  { key: 'action', label: '操作', visible: true, width: 170 },
]

// daterange 值兼容 dayjs 对象 / 字符串两种形态
const toDateStr = (value: unknown): string => {
  if (!value) return ''
  if (typeof value === 'string') return value.slice(0, 10)
  if (typeof value === 'object') {
    const formatFn = (value as { format?: (f?: string) => string }).format
    if (typeof formatFn === 'function') {
      const formatted = formatFn.call(value, 'YYYY-MM-DD')
      if (typeof formatted === 'string') return formatted
    }
  }
  return ''
}

// 后端 LocalDateTime 序列化为 ISO（2026-11-26T10:23:45），列表统一格式化显示
const formatDateTime = (value?: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : ''

/** 组织树节点（SYS_DEPTS 返回） */
interface OrgNode {
  id: number
  deptName: string
  nodeType?: string
  children?: OrgNode[]
}

export default function RegularPurchaseList() {
  const navigate = useNavigate()
  const menuTitle = useMenuTitle()

  const [dataSource, setDataSource] = useState<PurchaseApplyRecord[]>([])
  const [filterParams, setFilterParams] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [columnFields, setColumnFields] = useState<ColumnField[]>(defaultColumnFields)

  // 最新筛选条件快照：分页切换、状态流转后刷新列表时使用
  const filterRef = useRef<Record<string, unknown>>({})

  // 组织数据：公司/部门下拉选项（筛选区字段与列表列对齐）
  const [companyOptions, setCompanyOptions] = useState<{ label: string; value: string }[]>([])
  const [deptOptions, setDeptOptions] = useState<{ label: string; value: string }[]>([])
  useEffect(() => {
    get<OrgNode[]>(API_ENDPOINTS.SYS_DEPTS, { pageSize: 1000 })
      .then((res) => {
        const raw: unknown = res.data
        const records: OrgNode[] = Array.isArray(raw) ? raw : (raw as { list?: OrgNode[] })?.list || []
        setCompanyOptions(
          records.filter((n) => n.nodeType === 'COMPANY').map((n) => ({ label: n.deptName, value: n.deptName })),
        )
        const seen = new Set<string>()
        const deptList: { label: string; value: string }[] = []
        for (const node of records) {
          if (node.nodeType === 'COMPANY' || !node.deptName || seen.has(node.deptName)) continue
          seen.add(node.deptName)
          deptList.push({ label: node.deptName, value: node.deptName })
        }
        setDeptOptions(deptList)
      })
      .catch(() => CompanyMessage.error('获取组织数据失败'))
  }, [])

  // 公司/部门筛选下拉注入组织选项（value 用名称与列显示对齐，后端按名称模糊查询）
  const filterFields = useMemo<FieldDefinition[]>(
    () =>
      fields.map((field) => {
        if (field.key === 'companyName') {
          const { hideInFilter: _hide, ...rest } = field
          return { ...rest, type: 'select' as const, options: companyOptions }
        }
        if (field.key === 'departmentName') {
          const { hideInFilter: _hide, ...rest } = field
          return { ...rest, type: 'select' as const, options: deptOptions }
        }
        return field
      }),
    [companyOptions, deptOptions],
  )

  const fetchList = useCallback(async (page: number, size: number, filters: Record<string, unknown>) => {
    setLoading(true)
    try {
      const range = filters.createTime
      const timeStart = Array.isArray(range) ? toDateStr(range[0]) : ''
      const timeEnd = Array.isArray(range) ? toDateStr(range[1]) : ''
      const res = await get<PurchasePageData>(API_ENDPOINTS.PURCHASE_APPLICATIONS, {
        pageNum: page,
        pageSize: size,
        applicationNo: (filters.applicationNo as string) || undefined,
        name: (filters.name as string) || undefined,
        status: (filters.status as string) || undefined,
        companyName: (filters.companyName as string) || undefined,
        purchaseType: (filters.purchaseType as string) || undefined,
        purchaseMode: (filters.purchaseMode as string) || undefined,
        departmentName: (filters.departmentName as string) || undefined,
        createTimeStart: timeStart || undefined,
        createTimeEnd: timeEnd || undefined,
      })
      if (res.code === 200 && res.data) {
        setDataSource(res.data.list || [])
        setPagination((prev) => ({ ...prev, current: page, pageSize: size, total: res.data?.total ?? 0 }))
      } else {
        CompanyMessage.error(res.message || '获取采购申请列表失败')
      }
    } catch (error) {
      CompanyMessage.error(error instanceof Error ? error.message : '获取采购申请列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchList(1, 10, {})
  }, [fetchList])

  const handleSearch = useCallback(
    (data: Record<string, unknown>) => {
      filterRef.current = data || {}
      setFilterParams(data || {})
      fetchList(1, pagination.pageSize, data || {})
    },
    [fetchList, pagination.pageSize],
  )

  const handleReset = useCallback(() => {
    filterRef.current = {}
    setFilterParams({})
    fetchList(1, pagination.pageSize, {})
  }, [fetchList, pagination.pageSize])

  const handleRefresh = useCallback(() => {
    fetchList(pagination.current, pagination.pageSize, filterRef.current)
  }, [fetchList, pagination])

  const handlePaginationChange = useCallback(
    (next: { current: number; pageSize: number }) => {
      fetchList(next.current, next.pageSize, filterRef.current)
    },
    [fetchList],
  )

  const handleColumnSettingsChange = useCallback((next: ColumnField[]) => {
    setColumnFields(next)
  }, [])

  const handleColumnSettingsReset = useCallback(() => {
    setColumnFields(defaultColumnFields)
  }, [])

  const handleRefreshAfterAction = useCallback(
    () => fetchList(pagination.current, pagination.pageSize, filterRef.current),
    [fetchList, pagination],
  )

  // 提交审批：草稿/已驳回 → 待审批
  const handleSubmit = useCallback(
    async (row: PurchaseApplyRecord) => {
      try {
        const res = await put(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${row.id}/submit`)
        if (res.code === 200) {
          CompanyMessage.success('提交成功，已进入审批流程')
          handleRefreshAfterAction()
        } else {
          CompanyMessage.error(res.message || '提交失败')
        }
      } catch (error) {
        CompanyMessage.error(error instanceof Error ? error.message : '提交失败')
      }
    },
    [handleRefreshAfterAction],
  )

  // 撤回：待审批 → 草稿（同时撤回审批流实例）
  const handleRevoke = useCallback(
    async (row: PurchaseApplyRecord) => {
      try {
        const res = await put(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${row.id}/revoke`)
        if (res.code === 200) {
          CompanyMessage.success('已撤回，申请单回到草稿状态')
          handleRefreshAfterAction()
        } else {
          CompanyMessage.error(res.message || '撤回失败')
        }
      } catch (error) {
        CompanyMessage.error(error instanceof Error ? error.message : '撤回失败')
      }
    },
    [handleRefreshAfterAction],
  )

  const handleDelete = useCallback(
    async (row: PurchaseApplyRecord) => {
      try {
        const res = await del(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${row.id}`)
        if (res.code === 200) {
          CompanyMessage.success('删除成功')
          handleRefreshAfterAction()
        } else {
          CompanyMessage.error(res.message || '删除失败')
        }
      } catch (error) {
        CompanyMessage.error(error instanceof Error ? error.message : '删除失败')
      }
    },
    [handleRefreshAfterAction],
  )

  const bodyCell = useCallback(
    (column: Record<string, unknown>, record: Record<string, unknown>) => {
      const row = record as unknown as PurchaseApplyRecord

      if (column.key === 'purchaseMode') {
        return <span>{PURCHASE_MODE_MAP[row.purchaseMode] ?? row.purchaseMode}</span>
      }

      if (column.key === 'budgetAmount') {
        return (
          <span>
            {row.budgetAmount == null
              ? '-'
              : Number(row.budgetAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
          </span>
        )
      }

      if (column.key === 'status') {
        const status = STATUS_MAP[row.status]
        return status ? <Tag color={status.color}>{status.text}</Tag> : <span>{row.status}</span>
      }

      if (column.key === 'createTime') {
        return <span>{formatDateTime(row.createTime)}</span>
      }

      if (column.key === 'updateTime') {
        return <span>{formatDateTime(row.updateTime)}</span>
      }

      if (column.key === 'action') {
        // 所有状态均可查看详情（固定操作列第一项）；其余按钮按申请单状态显示
        const buttons: ActionButton[] = [
          {
            key: 'detail',
            label: '详情',
            onClick: () => CompanyMessage.info('详情页待设计稿确认后开发'),
          },
        ]
        if (row.status === 'draft' || row.status === 'rejected') {
          buttons.push(
            { key: 'edit', label: '编辑', onClick: () => navigate(`/purchase-apply/regular/create?id=${row.id}`) },
            { key: 'submit', label: '提交', onClick: () => handleSubmit(row) },
            {
              key: 'delete',
              label: '删除',
              confirm: true,
              confirmTitle: `确定删除申请单「${row.name}」吗？`,
              onClick: () => handleDelete(row),
            },
          )
        } else if (row.status === 'pending') {
          buttons.push({
            key: 'revoke',
            label: '撤回',
            confirm: true,
            confirmTitle: `确定撤回申请单「${row.name}」吗？撤回后回到草稿状态。`,
            onClick: () => handleRevoke(row),
          })
        }
        return <ActionCell buttons={buttons} />
      }

      return undefined
    },
    [handleDelete, handleRevoke, handleSubmit, navigate],
  )

  return (
    <SmartListTemplate
      title={menuTitle || '常规采购'}
      fields={filterFields}
      dataSource={dataSource}
      loading={loading}
      pagination={pagination}
      rowKey="id"
      filterParams={filterParams}
      onSearch={handleSearch}
      onReset={handleReset}
      onRefresh={handleRefresh}
      onPaginationChange={handlePaginationChange}
      bodyCell={bodyCell}
      columnFields={columnFields}
      defaultColumnFields={defaultColumnFields}
      onColumnSettingsChange={handleColumnSettingsChange}
      onColumnSettingsReset={handleColumnSettingsReset}
      toolbarActions={
        <CompanyButton type="primary" onClick={() => navigate('/purchase-apply/regular/create')}>
          新增申请
        </CompanyButton>
      }
    />
  )
}
