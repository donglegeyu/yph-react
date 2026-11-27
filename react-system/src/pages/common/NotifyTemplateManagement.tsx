import { useCallback, useEffect, useState } from 'react'
import { theme } from 'antd'
import {
  ActionCell,
  CompanyButton,
  CompanyForm,
  CompanyInput,
  CompanyMessage,
  CompanyRadio,
  CompanySelect,
  CompanySpace,
  CompanyTag,
  DrawerDetailTemplate,
  DrawerFormTemplate,
  SmartListTemplate,
  type ColumnField,
  type FieldDefinition,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { useMenuTitle } from '@/hooks'
import { del, get, post, put } from '@/utils/request'

interface NotifyTemplateRecord {
  [key: string]: unknown
  id: number
  code: string
  name: string
  type: number
  content: string
  status: number
  remark: string | null
  createTime: string
}

interface SysUserOption {
  id: number
  username: string
  nickname?: string
}

interface TemplateOption {
  id: number
  code: string
  name: string
}

interface TemplateFormValues {
  code: string
  name: string
  type: number
  content: string
  status: number
  remark?: string
}

/** 与后端 V36 迁移对齐：1=系统通知 2=审批通知（预留） */
const typeMap: Record<number, string> = { 1: '系统通知', 2: '审批通知' }

const TYPE_OPTIONS = [
  { label: '系统通知', value: 1 },
  { label: '审批通知', value: 2 },
]

const STATUS_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 },
]

const fields: FieldDefinition[] = [
  { key: 'code', label: '模板编码', type: 'input', width: 160 },
  { key: 'name', label: '模板名称', type: 'input', width: 160 },
  { key: 'type', label: '类型', type: 'select', width: 110, options: [
    { label: '全部', value: '' },
    ...TYPE_OPTIONS,
  ]},
  { key: 'status', label: '状态', type: 'select', width: 100, options: [
    { label: '全部', value: '' },
    ...STATUS_OPTIONS,
  ]},
  { key: 'content', label: '模板内容', type: 'item', hideInFilter: true },
  { key: 'createTime', label: '创建时间', type: 'item', width: 180, hideInFilter: true },
  { key: 'action', label: '操作', type: 'item', width: 164, fixed: 'right' },
]

const defaultColumnFields: ColumnField[] = [
  { key: 'name', label: '模板名称', visible: true, width: 160 },
  { key: 'code', label: '模板编码', visible: true, width: 180 },
  { key: 'type', label: '类型', visible: true, width: 100 },
  { key: 'content', label: '模板内容', visible: true, width: 320 },
  { key: 'status', label: '状态', visible: true, width: 90 },
  { key: 'createTime', label: '创建时间', visible: true, width: 180 },
]

/** 拆分模板内容：{param} 占位符单独切段，供列表淡化展示 */
const splitContentParts = (content: string): string[] => content.split(/(\{[a-zA-Z0-9_]+\})/g)
const PLACEHOLDER_RE = /^\{[a-zA-Z0-9_]+\}$/

export function NotifyTemplateManagement() {
  const menuTitle = useMenuTitle()
  const { token } = theme.useToken()

  /** 受控分页状态（SmartListTemplate 为受控数据模式，fetchData 仅 StatisticsListPage 提供） */
  const [loading, setLoading] = useState(true)
  const [dataSource, setDataSource] = useState<NotifyTemplateRecord[]>([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [size, setSize] = useState(20)
  const [filterParams, setFilterParams] = useState<Record<string, unknown>>({})
  const [refreshKey, setRefreshKey] = useState(0)

  const reload = useCallback(() => {
    setLoading(true)
    setRefreshKey((key) => key + 1)
  }, [])

  useEffect(() => {
    let ignore = false
    async function run() {
      try {
        const params: Record<string, unknown> = { pageNum: current, pageSize: size, ...filterParams }
        Object.keys(params).forEach((k) => {
          if (params[k] === '' || params[k] == null) delete params[k]
        })
        // 后端 PageResponse 契约（list/pageNum/pageSize），在此边界如实映射
        const res = await get<{ list: NotifyTemplateRecord[]; total: number }>(
          API_ENDPOINTS.NOTIFY_TEMPLATES,
          params,
        )
        if (ignore) return
        if (res.code === 200 && res.data) {
          setDataSource(res.data.list || [])
          setTotal(res.data.total || 0)
        } else {
          CompanyMessage.error(res.message || '模板列表加载失败')
        }
      } catch {
        if (!ignore) CompanyMessage.error('模板列表加载失败')
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    void run()
    return () => {
      ignore = true
    }
  }, [current, size, filterParams, refreshKey])

  const [formVisible, setFormVisible] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form] = CompanyForm.useForm<TemplateFormValues>()

  // 详情抽屉
  const [detailRecord, setDetailRecord] = useState<NotifyTemplateRecord | null>(null)

  // 发送抽屉
  const [sendVisible, setSendVisible] = useState(false)
  const [sendLoading, setSendLoading] = useState(false)
  const [templateOptions, setTemplateOptions] = useState<TemplateOption[]>([])
  const [userOptions, setUserOptions] = useState<SysUserOption[]>([])
  const [sendTemplateCode, setSendTemplateCode] = useState<string | undefined>(undefined)
  const [sendUserIds, setSendUserIds] = useState<number[]>([])
  const [sendParams, setSendParams] = useState('')

  const openCreate = useCallback(() => {
    setEditingId(null)
    form.resetFields()
    form.setFieldsValue({ type: 1, status: 1 })
    setFormVisible(true)
  }, [form])

  const openEdit = useCallback(
    (record: NotifyTemplateRecord) => {
      setEditingId(record.id)
      form.setFieldsValue({
        code: record.code,
        name: record.name,
        type: record.type,
        content: record.content,
        status: record.status,
        remark: record.remark ?? undefined,
      })
      setFormVisible(true)
    },
    [form],
  )

  const handleFormSubmit = useCallback(async () => {
    try {
      const values = await form.validateFields()
      setFormLoading(true)
      const res =
        editingId === null
          ? await post(API_ENDPOINTS.NOTIFY_TEMPLATES, values)
          : await put(`${API_ENDPOINTS.NOTIFY_TEMPLATES}/${editingId}`, values)
      if (res.code === 200) {
        CompanyMessage.success(editingId === null ? '新增成功' : '编辑成功')
        setFormVisible(false)
        reload()
      } else {
        CompanyMessage.error(res.message || '操作失败')
      }
    } catch {
      /* 校验失败 */
    } finally {
      setFormLoading(false)
    }
  }, [form, editingId, reload])

  const handleToggleStatus = useCallback(
    async (record: NotifyTemplateRecord) => {
      const newStatus = record.status === 1 ? 0 : 1
      try {
        const res = await put(`${API_ENDPOINTS.NOTIFY_TEMPLATES}/${record.id}`, {
          ...record,
          status: newStatus,
        })
        if (res.code === 200) {
          CompanyMessage.success(newStatus === 1 ? '已启用' : '已停用')
          reload()
        } else {
          CompanyMessage.error(res.message || '操作失败')
        }
      } catch {
        CompanyMessage.error('操作失败')
      }
    },
    [reload],
  )

  const handleDelete = useCallback(
    async (record: NotifyTemplateRecord) => {
      try {
        const res = await del(`${API_ENDPOINTS.NOTIFY_TEMPLATES}/${record.id}`)
        if (res.code === 200) {
          CompanyMessage.success('删除成功')
          reload()
        } else {
          CompanyMessage.error(res.message || '删除失败')
        }
      } catch {
        CompanyMessage.error('删除失败')
      }
    },
    [reload],
  )

  // 打开发送抽屉：拉启用模板 + 用户列表
  const openSend = useCallback(async () => {
    setSendVisible(true)
    setSendTemplateCode(undefined)
    setSendUserIds([])
    setSendParams('')
    try {
      const [tplRes, userRes] = await Promise.all([
        get<{ list: NotifyTemplateRecord[] }>(API_ENDPOINTS.NOTIFY_TEMPLATES, { pageNum: 1, pageSize: 100, status: 1 }),
        // sys/users 接口返回 Result<PageResult<SysUserVO>>，data 为 PageResult（list/pageNum/pageSize）
        get<{ list: SysUserOption[] }>(API_ENDPOINTS.SYS_USERS, { pageNum: 1, pageSize: 200 }),
      ])
      if (tplRes.code === 200) {
        setTemplateOptions((tplRes.data?.list || []).map((t) => ({ id: t.id, code: t.code, name: t.name })))
      }
      if (userRes.code === 200) {
        setUserOptions(userRes.data?.list || [])
      }
    } catch {
      CompanyMessage.error('加载数据失败')
    }
  }, [])

  const handleSend = useCallback(async () => {
    if (!sendTemplateCode) {
      CompanyMessage.warning('请选择消息模板')
      return
    }
    if (sendUserIds.length === 0) {
      CompanyMessage.warning('请选择接收用户')
      return
    }
    let params: Record<string, unknown> = {}
    if (sendParams.trim()) {
      try {
        params = JSON.parse(sendParams)
      } catch {
        CompanyMessage.error('模板参数必须是合法 JSON，如 {"content":"xx"}')
        return
      }
    }
    setSendLoading(true)
    try {
      const res = await post(API_ENDPOINTS.NOTIFY_MESSAGES_SEND, {
        templateCode: sendTemplateCode,
        userIds: sendUserIds,
        params,
      })
      if (res.code === 200) {
        CompanyMessage.success('发送成功')
        setSendVisible(false)
      } else {
        CompanyMessage.error(res.message || '发送失败')
      }
    } catch {
      CompanyMessage.error('发送失败')
    } finally {
      setSendLoading(false)
    }
  }, [sendTemplateCode, sendUserIds, sendParams])

  const bodyCell = useCallback(
    (column: Record<string, unknown>, record: Record<string, unknown>) => {
      const tpl = record as unknown as NotifyTemplateRecord

      if (column.key === 'type') {
        return <span>{typeMap[tpl.type] || '未知'}</span>
      }

      if (column.key === 'status') {
        return (
          <CompanyTag color={tpl.status === 1 ? 'success' : 'default'}>
            {tpl.status === 1 ? '启用' : '停用'}
          </CompanyTag>
        )
      }

      if (column.key === 'content') {
        // 占位符 {param} 淡化展示，正文正常色
        const parts = splitContentParts(tpl.content || '-')
        return (
          <span>
            {parts.map((part, i) =>
              PLACEHOLDER_RE.test(part) ? (
                <span key={i} style={{ color: token.colorTextQuaternary }}>
                  {part}
                </span>
              ) : (
                <span key={i}>{part}</span>
              ),
            )}
          </span>
        )
      }

      if (column.key === 'createTime') {
        return <span>{tpl.createTime ? String(tpl.createTime).replace('T', ' ').slice(0, 19) : '-'}</span>
      }

      if (column.key === 'action') {
        const buttons = [
          { key: 'detail', label: '详情', onClick: () => setDetailRecord(tpl) },
          { key: 'edit', label: '编辑', onClick: () => openEdit(tpl) },
          {
            key: 'toggle',
            label: tpl.status === 1 ? '停用' : '启用',
            onClick: () => handleToggleStatus(tpl),
          },
          {
            key: 'delete',
            label: '删除',
            confirm: true,
            confirmTitle: '确定删除该模板？',
            onClick: () => handleDelete(tpl),
          },
        ]
        return <ActionCell buttons={buttons} />
      }

      return null
    },
    [openEdit, handleToggleStatus, handleDelete, token],
  )

  // 主按钮在前，次按钮在后；多按钮用 CompanySpace 包裹
  const toolbarActions = (
    <CompanySpace size={8}>
      <CompanyButton type="primary" onClick={openCreate}>
        新增模板
      </CompanyButton>
      <CompanyButton onClick={openSend}>发送消息</CompanyButton>
    </CompanySpace>
  )

  return (
    <>
      <SmartListTemplate
        title={menuTitle || '消息模板'}
        fields={fields}
        dataSource={dataSource as unknown as Record<string, unknown>[]}
        loading={loading}
        pagination={{ current, pageSize: size, total }}
        onSearch={(data) => {
          setLoading(true)
          setCurrent(1)
          setFilterParams(data as Record<string, unknown>)
        }}
        onReset={() => {
          setLoading(true)
          setCurrent(1)
          setFilterParams({})
        }}
        onPaginationChange={({ current: page, pageSize }) => {
          setLoading(true)
          setCurrent(page)
          setSize(pageSize)
        }}
        columnFields={defaultColumnFields}
        defaultColumnFields={defaultColumnFields}
        onRefresh={reload}
        toolbarActions={toolbarActions}
        bodyCell={bodyCell}
      />

      <DrawerFormTemplate
        title={editingId === null ? '新增模板' : '编辑模板'}
        open={formVisible}
        onClose={() => setFormVisible(false)}
        width={480}
        submitLoading={formLoading}
        onSubmit={handleFormSubmit}
        destroyOnHidden
      >
        <CompanyForm form={form} layout="vertical">
          <CompanyForm.Item
            name="code"
            label="模板编码"
            rules={[{ required: true, message: '请输入' }]}
            extra="全局唯一，如 order_shipped"
          >
            <CompanyInput placeholder="请输入" maxLength={64} />
          </CompanyForm.Item>
          <CompanyForm.Item name="name" label="模板名称" rules={[{ required: true, message: '请输入' }]}>
            <CompanyInput placeholder="请输入" maxLength={100} />
          </CompanyForm.Item>
          <CompanyForm.Item name="type" label="类型">
            <CompanyRadio.Group options={TYPE_OPTIONS} />
          </CompanyForm.Item>
          <CompanyForm.Item
            name="content"
            label="模板内容"
            rules={[{ required: true, message: '请输入' }]}
            extra="支持 {paramName} 占位符，发送时按参数渲染"
          >
            <CompanyInput.TextArea rows={4} maxLength={500} placeholder="如：您的订单 {orderNo} 已发货" />
          </CompanyForm.Item>
          <CompanyForm.Item name="status" label="状态">
            <CompanyRadio.Group options={STATUS_OPTIONS} />
          </CompanyForm.Item>
          <CompanyForm.Item name="remark" label="备注">
            <CompanyInput.TextArea rows={2} maxLength={200} placeholder="模板说明" />
          </CompanyForm.Item>
        </CompanyForm>
      </DrawerFormTemplate>

      <DrawerFormTemplate
        title="发送消息"
        open={sendVisible}
        onClose={() => setSendVisible(false)}
        width={480}
        submitLoading={sendLoading}
        onSubmit={handleSend}
        submitText="发送"
        destroyOnHidden
      >
        <CompanyForm layout="vertical">
          <CompanyForm.Item label="消息模板" required>
            <CompanySelect
              placeholder="请选择"
              style={{ width: '100%' }}
              value={sendTemplateCode}
              onChange={setSendTemplateCode}
              options={templateOptions.map((t) => ({ label: `${t.name}（${t.code}）`, value: t.code }))}
            />
          </CompanyForm.Item>
          <CompanyForm.Item label="接收用户" required extra="可多选，仅站内信">
            <CompanySelect
              mode="multiple"
              placeholder="请选择"
              style={{ width: '100%' }}
              value={sendUserIds}
              onChange={setSendUserIds}
              options={userOptions.map((u) => ({
                label: u.nickname ? `${u.nickname}（${u.username}）` : u.username,
                value: u.id,
              }))}
              optionFilterProp="label"
              showSearch
            />
          </CompanyForm.Item>
          <CompanyForm.Item label="模板参数（JSON）" extra="对应模板中的 {paramName} 占位符，如 {&quot;content&quot;:&quot;十一放假通知&quot;}">
            <CompanyInput.TextArea
              rows={3}
              value={sendParams}
              onChange={(e) => setSendParams(e.target.value)}
              placeholder='{"content":"十一放假通知"}'
              maxLength={500}
            />
          </CompanyForm.Item>
        </CompanyForm>
      </DrawerFormTemplate>

      <DrawerDetailTemplate
        title="模板详情"
        open={detailRecord !== null}
        onClose={() => setDetailRecord(null)}
        name={detailRecord?.name}
        tags={
          detailRecord ? (
            <CompanyTag color={detailRecord.status === 1 ? 'success' : 'default'}>
              {detailRecord.status === 1 ? '启用' : '停用'}
            </CompanyTag>
          ) : undefined
        }
        fields={
          detailRecord
            ? [
                { label: '模板编码', value: detailRecord.code },
                { label: '类型', value: typeMap[detailRecord.type] || '未知' },
                {
                  label: '创建时间',
                  value: detailRecord.createTime
                    ? String(detailRecord.createTime).replace('T', ' ').slice(0, 19)
                    : '-',
                },
              ]
            : undefined
        }
      >
        {detailRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 14 }}>
            <div>
              <div style={{ color: token.colorTextSecondary, marginBottom: 4 }}>模板内容</div>
              <div style={{ lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                {splitContentParts(detailRecord.content || '-').map((part, i) =>
                  PLACEHOLDER_RE.test(part) ? (
                    <span key={i} style={{ color: token.colorTextQuaternary }}>{part}</span>
                  ) : (
                    <span key={i}>{part}</span>
                  ),
                )}
              </div>
            </div>
            <div>
              <div style={{ color: token.colorTextSecondary, marginBottom: 4 }}>备注</div>
              <div style={{ lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {detailRecord.remark || '-'}
              </div>
            </div>
          </div>
        )}
      </DrawerDetailTemplate>
    </>
  )
}
