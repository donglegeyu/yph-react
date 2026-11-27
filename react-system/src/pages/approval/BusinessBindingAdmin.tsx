import { useCallback, useEffect, useMemo, useState } from 'react'
import { Space } from 'antd'
import {
  ActionCell,
  CompanyButton,
  CompanyDrawer,
  CompanyForm,
  CompanyInput,
  CompanyMessage,
  CompanySelect,
  CompanySwitch,
  CompanyTag,
  SmartListTemplate,
} from '@donglegeyu/company-ui'
import type { ColumnField, FieldDefinition } from '@donglegeyu/company-ui'
import {
  fetchBusinessBindings,
  fetchProcessDesigns,
  fetchRegisteredBusinessTypes,
  fmtTime,
  saveBusinessBinding,
  toggleBusinessBinding,
  type BusinessBindingItem,
  type BusinessTypeOption,
  type ProcessDesignItem,
} from './api'

const fields: FieldDefinition[] = [
  { key: 'businessName', label: '业务名称', type: 'input' },
  { key: 'businessType', label: '业务类型', type: 'input' },
  { key: 'processKey', label: '绑定流程', type: 'input' },
  {
    key: 'approvalMode',
    label: '审批模式',
    type: 'select',
    width: 110,
    options: [
      { label: '全部', value: '' },
      { label: '必审', value: 'required' },
      { label: '可免审', value: 'optional' },
    ],
  },
  {
    key: 'enabled',
    label: '状态',
    type: 'select',
    width: 100,
    options: [
      { label: '全部', value: '' },
      { label: '已启用', value: 'true' },
      { label: '已停用', value: 'false' },
    ],
  },
  { key: 'updateTime', label: '更新时间', type: 'daterange', width: 170 },
  { key: 'action', label: '操作', type: 'item', width: 140, fixed: 'right', hideInFilter: true },
]

const defaultColumnFields: ColumnField[] = [
  { key: 'businessName', label: '业务名称', visible: true },
  { key: 'businessType', label: '业务类型', visible: true },
  { key: 'processKey', label: '绑定流程', visible: true },
  { key: 'approvalMode', label: '审批模式', visible: true, width: 110 },
  { key: 'enabled', label: '状态', visible: true, width: 100 },
  { key: 'updateTime', label: '更新时间', visible: true, width: 170 },
]

/** 申请标题模板通用变量（与审批侧 ApprovalService#renderTitleTemplate 对齐） */
const TITLE_COMMON_VARS = ['业务名称', '申请人', '业务编号', '发起日期']

/** 标题模板段间固定分隔符 */
const TITLE_SEG_SEPARATOR = '-'

interface EditState {
  open: boolean
  /** 编辑时锁定业务类型（businessType 是绑定主键，不允许改） */
  record: BusinessBindingItem | null
}

export default function BusinessBindingAdmin() {
  const [loading, setLoading] = useState(true)
  const [columnFields, setColumnFields] = useState<ColumnField[]>(defaultColumnFields)
  const [records, setRecords] = useState<BusinessBindingItem[]>([])
  const [businessTypes, setBusinessTypes] = useState<BusinessTypeOption[]>([])
  const [designs, setDesigns] = useState<ProcessDesignItem[]>([])
  const [refreshKey, setRefreshKey] = useState(0)
  const [edit, setEdit] = useState<EditState>({ open: false, record: null })
  const [saving, setSaving] = useState(false)
  const [form] = CompanyForm.useForm()

  /** 筛选状态：onSearch/onReset 驱动，effect 依赖变化即重新拉取 */
  const [filters, setFilters] = useState<{
    businessName?: string
    businessType?: string
    processKey?: string
    approvalMode?: string
    enabled?: string
    updateTimeFrom?: string
    updateTimeTo?: string
  }>({})

  useEffect(() => {
    let ignore = false
    async function run() {
      try {
        const [bindingRes, typeRes, designRes] = await Promise.all([
          fetchBusinessBindings(filters),
          fetchRegisteredBusinessTypes(),
          fetchProcessDesigns(),
        ])
        if (ignore) return
        if (bindingRes.code === 200 && bindingRes.data) {
          setRecords(bindingRes.data)
        } else {
          CompanyMessage.error(bindingRes.message || '绑定列表加载失败')
        }
        if (typeRes.code === 200 && typeRes.data) setBusinessTypes(typeRes.data)
        if (designRes.code === 200 && designRes.data) setDesigns(designRes.data)
      } catch {
        if (!ignore) CompanyMessage.error('绑定列表加载失败')
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    void run()
    return () => {
      ignore = true
    }
  }, [filters, refreshKey])

  /** 事件路径刷新：亮 loading 并触发 effect 重新拉取 */
  const reload = useCallback(() => {
    setLoading(true)
    setRefreshKey((key) => key + 1)
  }, [])

  /** 已发布流程定义 key 集合，用于绑定流程下拉 */
  const publishedKeys = useMemo(() => new Set(designs.map((d) => d.processKey)), [designs])

  /** 当前选中业务类型（标题模板的表单字段组随其联动） */
  const watchedBusinessType = CompanyForm.useWatch('businessType', form)
  const seg1 = CompanyForm.useWatch('titleSeg1', form)
  const seg2 = CompanyForm.useWatch('titleSeg2', form)
  const seg3 = CompanyForm.useWatch('titleSeg3', form)

  /** 当前业务类型可用于标题模板的表单字段 */
  const businessFields = useMemo(
    () => businessTypes.find((type) => type.value === watchedBusinessType)?.fields ?? [],
    [businessTypes, watchedBusinessType],
  )

  /** 标题模板分组选项：通用变量固定，表单字段随业务类型联动 */
  const titleSegGroups = useMemo(() => {
    const groups: { label: string; options: { value: string; label: string }[] }[] = [
      {
        label: '通用变量',
        options: TITLE_COMMON_VARS.map((name) => ({ value: `{${name}}`, label: `{${name}}` })),
      },
    ]
    if (businessFields.length) {
      groups.push({
        label: '表单字段',
        options: businessFields.map((field) => ({ value: `{${field.key}}`, label: `{${field.label}}` })),
      })
    }
    return groups
  }, [businessFields])

  /** 单段下拉 options：分组选项 + 段值不在选项集时的自定义兜底项（兼容历史手工模板） */
  const segOptionsWith = (value?: string) => {
    const known = titleSegGroups.some((group) => group.options.some((opt) => opt.value === value))
    if (value && !known) {
      return [...titleSegGroups, { label: '自定义', options: [{ value, label: value }] }]
    }
    return titleSegGroups
  }

  const openEdit = (record: BusinessBindingItem | null) => {
    setEdit({ open: true, record })
    // 历史模板按 - 拆为三段回显；段数超过 3 时多余内容并入第三段，避免保存时丢失
    const segs = (record?.titleTemplate ?? '').split(TITLE_SEG_SEPARATOR)
    form.setFieldsValue({
      businessType: record?.businessType,
      businessName: record?.businessName,
      processKey: record?.processKey ?? undefined,
      approvalMode: record?.approvalMode ?? 'required',
      entryPath: record?.entryPath ?? undefined,
      titleSeg1: segs[0] || undefined,
      titleSeg2: segs[1] || undefined,
      titleSeg3: segs.slice(2).join(TITLE_SEG_SEPARATOR) || undefined,
      enabled: record?.enabled ?? true,
      remark: record?.remark ?? undefined,
    })
  }

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      const res = await saveBusinessBinding({
        businessType: values.businessType,
        businessName: values.businessName,
        processKey: values.processKey || null,
        approvalMode: values.approvalMode,
        entryPath: values.entryPath || null,
        titleTemplate:
          [values.titleSeg1, values.titleSeg2, values.titleSeg3]
            .filter(Boolean)
            .join(TITLE_SEG_SEPARATOR) || null,
        enabled: values.enabled,
        remark: values.remark || null,
      })
      if (res.code === 200) {
        CompanyMessage.success('保存成功')
        setEdit({ open: false, record: null })
        reload()
      } else {
        CompanyMessage.error(res.message || '保存失败')
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      const message = error instanceof Error && error.message ? error.message : '保存失败'
      CompanyMessage.error(message)
    } finally {
      setSaving(false)
    }
  }

  const handleToggle = async (record: BusinessBindingItem) => {
    try {
      const res = await toggleBusinessBinding(record.id, !record.enabled)
      if (res.code === 200) {
        CompanyMessage.success(record.enabled ? '已停用' : '已启用')
        reload()
      } else {
        CompanyMessage.error(res.message || '操作失败')
      }
    } catch {
      CompanyMessage.error('操作失败')
    }
  }

  return (
    <>
      <SmartListTemplate
        title="业务流程配置"
        fields={fields}
        columnFields={columnFields}
        onColumnSettingsChange={setColumnFields}
        defaultColumnFields={defaultColumnFields}
        dataSource={records as unknown as Record<string, unknown>[]}
        loading={loading}
        pagination={false}
        rowKey="id"
        onSearch={(data) => {
          setLoading(true)
          const range = data.updateTime as string[] | undefined
          setFilters({
            businessName: (data.businessName as string) || undefined,
            businessType: (data.businessType as string) || undefined,
            processKey: (data.processKey as string) || undefined,
            approvalMode: (data.approvalMode as string) || undefined,
            enabled: (data.enabled as string) || undefined,
            updateTimeFrom: range?.[0],
            updateTimeTo: range?.[1],
          })
        }}
        onReset={() => {
          setLoading(true)
          setFilters({})
        }}
        onRefresh={() => reload()}
        toolbarActions={
          <CompanyButton type="primary" onClick={() => openEdit(null)}>
            新增绑定
          </CompanyButton>
        }
        bodyCell={(column, record) => {
          if (column.key === 'businessType') return <code>{record.businessType as string}</code>
          if (column.key === 'processKey') {
            const key = record.processKey as string | null
            if (!key) return <CompanyTag color="warning">未绑定</CompanyTag>
            return (
              <>
                <code>{key}</code>
                {!publishedKeys.has(key) && (
                  <CompanyTag color="error" style={{ marginLeft: 6 }}>
                    流程未发布
                  </CompanyTag>
                )}
              </>
            )
          }
          if (column.key === 'approvalMode') {
            return (record.approvalMode as string) === 'required' ? (
              <CompanyTag color="processing">必审</CompanyTag>
            ) : (
              <CompanyTag>可免审</CompanyTag>
            )
          }
          if (column.key === 'enabled') {
            return (record.enabled as boolean) ? (
              <CompanyTag color="success">已启用</CompanyTag>
            ) : (
              <CompanyTag color="warning">已停用</CompanyTag>
            )
          }
          if (column.key === 'updateTime') return <>{fmtTime(record.updateTime as string)}</>
          if (column.key === 'action') {
            const item = record as unknown as BusinessBindingItem
            return (
              <ActionCell
                maxVisible={2}
                buttons={[
                  {
                    key: 'edit',
                    label: '编辑',
                    onClick: () => openEdit(item),
                  },
                  {
                    key: 'toggle',
                    label: item.enabled ? '停用' : '启用',
                    confirm: true,
                    confirmTitle: item.enabled
                      ? `确认停用「${item.businessName}」的流程绑定？停用后按免审规则处理`
                      : `确认启用「${item.businessName}」的流程绑定？`,
                    onClick: () => void handleToggle(item),
                  },
                ]}
              />
            )
          }
          return null
        }}
      />
      <CompanyDrawer
        title={edit.record ? `编辑绑定：${edit.record.businessName}` : '新增绑定'}
        open={edit.open}
        onClose={() => setEdit({ open: false, record: null })}
        width={520}
        footer={
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <CompanyButton onClick={() => setEdit({ open: false, record: null })}>取消</CompanyButton>
            <CompanyButton type="primary" loading={saving} onClick={() => void handleSave()}>
              保存
            </CompanyButton>
          </div>
        }
      >
        <CompanyForm form={form} layout="vertical">
          <CompanyForm.Item
            name="businessType"
            label="业务类型"
            rules={[{ required: true, message: '请选择业务类型' }]}
            extra={
              edit.record
                ? '业务类型是绑定主键，编辑时不可修改'
                : '仅列出主服务已注册回调处理器的业务类型'
            }
          >
            <CompanySelect
              placeholder="请选择业务类型"
              disabled={edit.record !== null}
              options={businessTypes}
            />
          </CompanyForm.Item>
          <CompanyForm.Item
            name="businessName"
            label="业务名称"
            rules={[{ required: true, message: '请输入业务名称' }]}
          >
            <CompanyInput placeholder="如：工匠申请" maxLength={128} />
          </CompanyForm.Item>
          <CompanyForm.Item
            name="processKey"
            label="绑定流程"
            extra="留空表示未绑定；对应流程定义中的流程标识，流程需已发布且未停用才能正常走审批"
          >
            <CompanySelect
              placeholder="请选择已发布的流程（可留空）"
              allowClear
              options={designs.map((design) => ({ value: design.processKey, label: `${design.name}（${design.processKey}）` }))}
            />
          </CompanyForm.Item>
          <CompanyForm.Item name="approvalMode" label="审批模式" rules={[{ required: true }]}>
            <CompanySelect
              options={[
                { value: 'required', label: '必审：绑定未就绪时提交报错' },
                { value: 'optional', label: '可免审：绑定未就绪时提交即通过' },
              ]}
            />
          </CompanyForm.Item>
          <CompanyForm.Item
            name="entryPath"
            label="发起入口路径"
            rules={[
              { pattern: /^\/.*/, message: '入口路径必须以前端路由前缀 / 开头' },
            ]}
            extra="选填；填写后「发起审批」页卡片可点击跳转到该业务页面，如 /craftsman-search"
          >
            <CompanyInput placeholder="如：/craftsman-search" maxLength={200} allowClear />
          </CompanyForm.Item>
          <CompanyForm.Item
            label="申请标题模板"
            extra="按顺序以「-」拼接生成申请标题，可只选一段；「表单字段」随业务类型联动，变量取不到时留空。全部留空则沿用各业务默认标题"
          >
            <Space size={6} style={{ display: 'flex' }}>
              <CompanyForm.Item name="titleSeg1" noStyle>
                <CompanySelect placeholder="第一段" allowClear style={{ width: 136 }} options={segOptionsWith(seg1)} />
              </CompanyForm.Item>
              <span style={{ flexShrink: 0 }}>-</span>
              <CompanyForm.Item name="titleSeg2" noStyle>
                <CompanySelect placeholder="第二段" allowClear style={{ width: 136 }} options={segOptionsWith(seg2)} />
              </CompanyForm.Item>
              <span style={{ flexShrink: 0 }}>-</span>
              <CompanyForm.Item name="titleSeg3" noStyle>
                <CompanySelect placeholder="第三段" allowClear style={{ width: 136 }} options={segOptionsWith(seg3)} />
              </CompanyForm.Item>
            </Space>
          </CompanyForm.Item>
          <CompanyForm.Item name="enabled" label="启用状态" valuePropName="checked" extra="停用后按免审规则处理">
            <CompanySwitch checkedChildren="启用" unCheckedChildren="停用" />
          </CompanyForm.Item>
          <CompanyForm.Item name="remark" label="备注">
            <CompanyInput.TextArea placeholder="选填" rows={2} maxLength={255} />
          </CompanyForm.Item>
        </CompanyForm>
      </CompanyDrawer>
    </>
  )
}
