import { useCallback, useEffect, useMemo, useState } from 'react'
import { theme } from 'antd'
import { useSearchParams } from 'react-router-dom'
import {
  ActionCell,
  CompanyButton,
  CompanyForm,
  CompanyInput,
  CompanyMessage,
  CompanyModal,
  CompanySelect,
  CompanyTag,
  SmartListTemplate,
} from '@donglegeyu/company-ui'
import type { ColumnField, FieldDefinition } from '@donglegeyu/company-ui'
import { useDomains } from '@/hooks/useDomainPermission'

/**
 * 域申请管理-测试（原「我的申请」，P3 权限自助申请）：申请域权限 → 审批 → 通过后自动授权。
 * 定位：测试入口——左侧菜单按权限过滤，用户看不到未授权的域，自助申请缺乏真实场景，
 *       故降级为测试用途；进度查询由「我发起的」(/approval/mine) 承担。
 * 接口：POST /api/auth-applies、GET /api/auth-applies/mine、POST /api/auth-applies/{id}/cancel
 */

interface ApplyItem {
  id: number
  applyType: string
  targetId: number
  targetName: string
  reason: string | null
  tempDays: number | null
  status: string
  approvalInstanceId: string | null
  rejectComment: string | null
  grantTime: string | null
  createTime: string
}

interface DomainOption {
  id: number
  domainKey: string
  domainName: string
}

const STATUS_META: Record<string, { text: string; color: 'processing' | 'success' | 'error' | 'default' }> = {
  pending: { text: '审批中', color: 'processing' },
  approved: { text: '已通过', color: 'success' },
  rejected: { text: '已拒绝', color: 'error' },
  cancelled: { text: '已撤销', color: 'default' },
  failed: { text: '发起失败', color: 'default' },
}

const PERIOD_OPTIONS = [
  { label: '永久', value: 0 },
  { label: '1 天（临时）', value: 1 },
  { label: '7 天（临时）', value: 7 },
  { label: '15 天（临时）', value: 15 },
  { label: '30 天（临时）', value: 30 },
]

const fields: FieldDefinition[] = [
  {
    key: 'status',
    label: '状态',
    type: 'select',
    width: 100,
    options: [
      { label: '全部', value: '' },
      { label: '审批中', value: 'pending' },
      { label: '已通过', value: 'approved' },
      { label: '已拒绝', value: 'rejected' },
      { label: '已撤销', value: 'cancelled' },
      { label: '发起失败', value: 'failed' },
    ],
  },
  { key: 'targetName', label: '目标域', type: 'input', width: 160 },
  {
    key: 'tempDays',
    label: '授权期限',
    type: 'select',
    width: 110,
    options: [
      { label: '全部', value: '' },
      { label: '永久', value: 0 },
      { label: '1 天（临时）', value: 1 },
      { label: '7 天（临时）', value: 7 },
      { label: '15 天（临时）', value: 15 },
      { label: '30 天（临时）', value: 30 },
    ],
  },
  { key: 'reason', label: '申请理由', type: 'input' },
  { key: 'createTime', label: '申请时间', type: 'daterange', width: 170 },
  { key: 'grantTime', label: '授权时间', type: 'daterange', width: 170 },
  { key: 'rejectComment', label: '拒绝理由', type: 'input' },
  { key: 'action', label: '操作', type: 'item', width: 90, fixed: 'right', hideInFilter: true },
]

const defaultColumnFields: ColumnField[] = [
  { key: 'status', label: '状态', visible: true, width: 100 },
  { key: 'targetName', label: '目标域', visible: true, width: 160 },
  { key: 'tempDays', label: '授权期限', visible: true, width: 110 },
  { key: 'reason', label: '申请理由', visible: true },
  { key: 'createTime', label: '申请时间', visible: true, width: 170 },
  { key: 'grantTime', label: '授权时间', visible: true, width: 170 },
  { key: 'rejectComment', label: '拒绝理由', visible: true },
]

function fmtTime(value?: string | null) {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 19)
}

interface FormValues {
  targetId: number
  reason: string
  tempDays: number
}

export default function MyApply() {
  const { token } = theme.useToken()
  const [form] = CompanyForm.useForm<FormValues>()
  const [columnFields, setColumnFields] = useState<ColumnField[]>(defaultColumnFields)
  const [searchParams, setSearchParams] = useSearchParams()

  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<ApplyItem[]>([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [size, setSize] = useState(10)
  /** 筛选状态：onSearch/onReset 驱动（与列表字段一致），变化即重新拉取 */
  const [filters, setFilters] = useState<{
    status?: string
    targetName?: string
    tempDays?: string
    reason?: string
    createTimeFrom?: string
    createTimeTo?: string
    grantTimeFrom?: string
    grantTimeTo?: string
    rejectComment?: string
  }>({})
  const [refreshKey, setRefreshKey] = useState(0)

  const [applyOpen, setApplyOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [domainOptions, setDomainOptions] = useState<DomainOption[]>([])
  const { fetchAllDomains } = useDomains()

  useEffect(() => {
    let ignore = false
    async function run() {
      try {
        const params = new URLSearchParams({ pageNum: String(current), pageSize: String(size) })
        if (filters.status) params.set('status', filters.status)
        if (filters.targetName) params.set('targetName', filters.targetName)
        if (filters.tempDays !== undefined) params.set('tempDays', filters.tempDays)
        if (filters.reason) params.set('reason', filters.reason)
        if (filters.createTimeFrom) params.set('createTimeFrom', filters.createTimeFrom)
        if (filters.createTimeTo) params.set('createTimeTo', filters.createTimeTo)
        if (filters.grantTimeFrom) params.set('grantTimeFrom', filters.grantTimeFrom)
        if (filters.grantTimeTo) params.set('grantTimeTo', filters.grantTimeTo)
        if (filters.rejectComment) params.set('rejectComment', filters.rejectComment)
        const res = await fetch(`/api/auth-applies/mine?${params.toString()}`)
        const json = await res.json()
        if (ignore) return
        if (json.code === 200 && json.data) {
          setRecords(json.data.list || [])
          setTotal(json.data.total || 0)
        } else {
          CompanyMessage.error(json.message || '加载失败')
        }
      } catch {
        if (!ignore) CompanyMessage.error('加载失败')
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    void run()
    return () => {
      ignore = true
    }
  }, [current, size, filters, refreshKey])

  const reload = useCallback(() => {
    setLoading(true)
    setRefreshKey((key) => key + 1)
  }, [])

  const openApply = () => {
    form.resetFields()
    setApplyOpen(true)
    if (domainOptions.length === 0) {
      void fetchAllDomains().then(setDomainOptions)
    }
  }

  // 从发起审批卡片直达（/approval/my-apply?apply=1）：进入即自动打开申请弹窗
  useEffect(() => {
    if (searchParams.get('apply') === '1') {
      openApply()
      searchParams.delete('apply')
      setSearchParams(searchParams, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)
      const res = await fetch('/api/auth-applies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applyType: 'DOMAIN_ACCESS',
          targetId: values.targetId,
          reason: values.reason,
          tempDays: values.tempDays > 0 ? values.tempDays : undefined,
        }),
      })
      const json = await res.json()
      if (json.code === 200) {
        setApplyOpen(false)
        CompanyMessage.success('申请已提交，等待审批')
        reload()
      } else {
        CompanyMessage.error(json.message || '提交失败')
      }
    } catch {
      // 表单校验失败
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = async (record: ApplyItem) => {
    try {
      const res = await fetch(`/api/auth-applies/${record.id}/cancel`, { method: 'POST' })
      const json = await res.json()
      if (json.code === 200) {
        CompanyMessage.success('已撤销')
        reload()
      } else {
        CompanyMessage.error(json.message || '撤销失败')
      }
    } catch {
      CompanyMessage.error('撤销失败')
    }
  }

  const toolbarActions = useMemo(
    () => (
      <CompanyButton type="primary" onClick={openApply}>
        申请权限
      </CompanyButton>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [domainOptions.length],
  )

  return (
    <>
      <SmartListTemplate
        title="域申请管理-测试"
        fields={fields}
        columnFields={columnFields}
        onColumnSettingsChange={setColumnFields}
        defaultColumnFields={defaultColumnFields}
        dataSource={records as unknown as Record<string, unknown>[]}
        loading={loading}
        rowKey="id"
        pagination={{ current, pageSize: size, total }}
        onPaginationChange={({ current: page, pageSize }) => {
          setLoading(true)
          setCurrent(page)
          setSize(pageSize)
        }}
        onSearch={(data) => {
          setLoading(true)
          setCurrent(1)
          const createTime = data.createTime as string[] | undefined
          const grantTime = data.grantTime as string[] | undefined
          setFilters({
            status: (data.status as string) || undefined,
            targetName: (data.targetName as string) || undefined,
            // 永久=0 是有效值，不能被 || undefined 吞掉
            tempDays: data.tempDays === '' || data.tempDays == null ? undefined : String(data.tempDays),
            reason: (data.reason as string) || undefined,
            createTimeFrom: createTime?.[0],
            createTimeTo: createTime?.[1],
            grantTimeFrom: grantTime?.[0],
            grantTimeTo: grantTime?.[1],
            rejectComment: (data.rejectComment as string) || undefined,
          })
        }}
        onReset={() => {
          setLoading(true)
          setCurrent(1)
          setFilters({})
        }}
        onRefresh={() => reload()}
        toolbarActions={toolbarActions}
        bodyCell={(column, record) => {
          const item = record as unknown as ApplyItem
          if (column.key === 'status') {
            const meta = STATUS_META[item.status] || { text: item.status, color: 'default' as const }
            return <CompanyTag color={meta.color}>{meta.text}</CompanyTag>
          }
          if (column.key === 'tempDays') {
            return <>{item.tempDays ? `${item.tempDays} 天（临时）` : '永久'}</>
          }
          if (column.key === 'reason') return <>{item.reason || '-'}</>
          if (column.key === 'createTime') return <>{fmtTime(item.createTime)}</>
          if (column.key === 'grantTime') return <>{fmtTime(item.grantTime)}</>
          if (column.key === 'rejectComment') {
            return (
              <div
                style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={item.rejectComment || undefined}
              >
                {item.rejectComment || '-'}
              </div>
            )
          }
          if (column.key === 'action') {
            return (
              <ActionCell
                maxVisible={3}
                buttons={[
                  ...(item.status === 'pending'
                    ? [
                        {
                          key: 'cancel',
                          label: '撤销',
                          danger: true,
                          confirm: true,
                          confirmTitle: `确定撤销「${item.targetName}」的域申请吗？`,
                          onClick: () => handleCancel(item),
                        },
                      ]
                    : []),
                ]}
              />
            )
          }
          return <>{(record as Record<string, unknown>)[String(column.key)]}</>
        }}
      />

      <CompanyModal
        title="申请权限"
        open={applyOpen}
        onOk={handleSubmit}
        onCancel={() => setApplyOpen(false)}
        okText="提交申请"
        confirmLoading={submitting}
        destroyOnHidden
      >
        <CompanyForm form={form} layout="vertical" initialValues={{ tempDays: 0 }}>
          <CompanyForm.Item
            name="targetId"
            label="目标域"
            rules={[{ required: true, message: '请选择目标域' }]}
          >
            <CompanySelect
              showSearch
              optionFilterProp="label"
              loading={domainOptions.length === 0}
              options={domainOptions.map((d) => ({ label: d.domainName, value: d.id }))}
              placeholder="请选择需要申请权限的域"
            />
          </CompanyForm.Item>
          <CompanyForm.Item
            name="reason"
            label="申请理由"
            rules={[
              { required: true, message: '请填写申请理由' },
              { max: 500, message: '理由不超过 500 字' },
            ]}
          >
            <CompanyInput.TextArea
              rows={3}
              maxLength={500}
              showCount
              placeholder="请说明申请该域权限的原因（审批人可见）"
            />
          </CompanyForm.Item>
          <CompanyForm.Item name="tempDays" label="授权期限">
            <CompanySelect options={PERIOD_OPTIONS} />
          </CompanyForm.Item>
          <div style={{ color: token.colorTextTertiary, fontSize: 12 }}>
            提交后由审批人审批，通过后自动授权；临时授权到期后次日自动回收。
          </div>
        </CompanyForm>
      </CompanyModal>
    </>
  )
}
