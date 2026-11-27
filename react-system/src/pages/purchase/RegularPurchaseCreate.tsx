import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import {
  Cascader,
  DatePicker,
  Input,
  InputNumber,
  Radio,
  Select,
  Space,
  Upload,
  type TableProps,
} from 'antd'
import { PaperClipOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons'
import {
  ActionCell,
  CompanyButton,
  CompanyCol,
  CompanyForm,
  CompanyMessage,
  CompanyRow,
  CompanyTable,
  FormPageTemplate,
  SectionTitle,
} from '@donglegeyu/company-ui'
import { API_ENDPOINTS } from '@/constants/api'
import { get, post, put } from '@/utils/request'
import { useSmartBack } from '@/hooks/useSmartBack'
import './RegularPurchaseCreate.scss'

const { TextArea } = Input

interface DetailRow {
  key: string
  goodsCode: string
  goodsName: string
  category: string
  spec: string
  quantity: number | string
  editing: boolean
}

interface AttachmentRow {
  key: string
  name: string
  url: string
  uploadTime: string
}

// 附件表格列（对齐设计稿：上传时间 260px / 文件名 flex / 操作列预览+下载）
// 操作列表头样式照抄组件库 createActionColumn（shared-components/tableActionColumn.js）：
// 左 24 = 单元格横向 16 + 操作按钮自身内边距 8，让表头「操作」文案与按钮文字左边缘对齐
const ACTION_COLUMN_HEADER_STYLE = { paddingLeft: 24, paddingRight: 16 }

const attachColumns: object[] = [
  { title: '上传时间', dataIndex: 'uploadTime', width: 260 },
  {
    title: '文件名称',
    dataIndex: 'name',
    render: (name: string) => (
      <Space>
        <PaperClipOutlined />
        <span>{name}</span>
      </Space>
    ),
  },
  {
    title: '操作',
    width: 120,
    onHeaderCell: () => ({ style: ACTION_COLUMN_HEADER_STYLE }),
    render: (_: unknown, row: AttachmentRow) => (
      <ActionCell
        buttons={[
          { key: 'preview', label: '预览', onClick: () => window.open(row.url, '_blank') },
          {
            key: 'download',
            label: '下载',
            onClick: () => {
              const a = document.createElement('a')
              a.href = row.url
              a.download = row.name
              a.click()
            },
          },
        ]}
      />
    ),
  },
]

// 级联地址（省市区）
interface AddressOption {
  value: string
  label: string
  children?: AddressOption[]
}

const ADDRESS_OPTIONS: AddressOption[] = [
  {
    value: 'zhejiang',
    label: '浙江省',
    children: [
      {
        value: 'hangzhou',
        label: '杭州市',
        children: [
          { value: 'xihu', label: '西湖区' },
          { value: 'binjiang', label: '滨江区' },
          { value: 'yuhang', label: '余杭区' },
          { value: 'xiaoshan', label: '萧山区' },
        ],
      },
      {
        value: 'ningbo',
        label: '宁波市',
        children: [
          { value: 'haishu', label: '海曙区' },
          { value: 'jiangbei', label: '江北区' },
        ],
      },
    ],
  },
  {
    value: 'jiangsu',
    label: '江苏省',
    children: [
      {
        value: 'nanjing',
        label: '南京市',
        children: [
          { value: 'xuanwu', label: '玄武区' },
          { value: 'jianye', label: '建邺区' },
        ],
      },
      {
        value: 'suzhou',
        label: '苏州市',
        children: [
          { value: 'gusu', label: '姑苏区' },
          { value: 'wuzhong', label: '吴中区' },
        ],
      },
    ],
  },
  {
    value: 'anhui',
    label: '安徽省',
    children: [
      {
        value: 'hefei',
        label: '合肥市',
        children: [
          { value: 'shushan', label: '蜀山区' },
          { value: 'baohe', label: '包河区' },
        ],
      },
    ],
  },
]

// 地址 value 链 → label 链（提交时拼接 receiveAddress）
const findAddressLabels = (values: string[]): string[] => {
  const labels: string[] = []
  let list: AddressOption[] = ADDRESS_OPTIONS
  for (const code of values) {
    const node = list.find((n) => n.value === code)
    if (!node) break
    labels.push(node.label)
    list = node.children || []
  }
  return labels
}

// label 链 → value 链（编辑回填）
const findAddressValues = (labels: string[]): string[] => {
  const values: string[] = []
  let list: AddressOption[] = ADDRESS_OPTIONS
  for (const label of labels) {
    const node = list.find((n) => n.label === label)
    if (!node) break
    values.push(node.value)
    list = node.children || []
  }
  return values
}

const BUDGET_TYPE_OPTIONS = [
  { label: '预算内', value: 'in' },
  { label: '预算外', value: 'out' },
]

const PURCHASE_MODE_OPTIONS = [
  { label: '询价采购', value: 'inquiry' },
  { label: '竞价采购', value: 'bidding' },
  { label: '框架协议', value: 'framework' },
  { label: '直接采购', value: 'direct' },
]

const PURCHASE_FORM_OPTIONS = [
  { label: '自采', value: 'self' },
  { label: '集采', value: 'central' },
]

interface Option {
  value: number
  label: string
}

interface DeptNode {
  id: number
  deptName: string
  nodeType?: string
  children?: DeptNode[]
}

// —— 后端数据契约 ——
interface PurchaseDetailItem {
  id: number
  goodsCode: string
  goodsName: string
  category: string
  spec: string
  quantity: number
  sort: number
}

interface PurchaseAttachmentItem {
  id: number
  name: string
  url: string
  uploadTime: string
  sort: number
}

interface PurchaseDetailVO {
  [key: string]: unknown
  id: number
  applicationNo: string
  name: string
  companyId: number
  companyName: string
  departmentId: number
  departmentName: string
  purchaseMode: string
  expectDate: string
  budgetType: string
  budgetAmount: number
  contactPerson: string
  contactPhone: string
  purchaseForm: string
  receiveAddress: string
  detailAddress: string
  purchaseType: string
  engineeringRatio: string
  remark: string
  applyRemark: string
  details: PurchaseDetailItem[]
  attachments: PurchaseAttachmentItem[]
}

interface DetailPayload {
  goodsCode: string
  goodsName: string
  category: string
  spec: string
  quantity: number
}

interface AttachmentPayload {
  name: string
  url: string
  uploadTime: string
}

interface PurchaseApplicationPayload {
  name: string
  companyId: number
  companyName: string
  departmentId: number
  departmentName: string
  purchaseMode: string
  expectDate?: string
  budgetType?: string
  budgetAmount?: number
  contactPerson?: string
  contactPhone?: string
  purchaseForm?: string
  receiveAddress?: string
  detailAddress?: string
  purchaseType?: string
  engineeringRatio?: string
  remark?: string
  applyRemark?: string
  details: DetailPayload[]
  attachments: AttachmentPayload[]
}

const formatDateTime = (value?: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : ''

// 明细行必填校验：返回字段错误映射（行级保存制报错样式）
const validateDetailRow = (row: DetailRow): Record<string, string> => {
  const errors: Record<string, string> = {}
  if (!row.goodsName?.trim()) errors.goodsName = '请输入商品名称'
  if (!row.category?.trim()) errors.category = '请输入品类'
  if (row.quantity === '' || row.quantity === null || row.quantity === undefined) {
    errors.quantity = '请输入数量'
  } else if (Number.isNaN(Number(row.quantity)) || Number(row.quantity) <= 0) {
    errors.quantity = '数量需大于 0'
  }
  return errors
}

interface FormValues {
  name: string
  company: number
  department: number
  purchaseMode: string
  expectDate?: dayjs.Dayjs | null
  budgetType?: string
  budgetAmount?: number
  contactPerson?: string
  contactPhone?: string
  purchaseForm?: string
  address?: string[]
  detailAddress?: string
  purchaseType?: string
  projectRatio?: string
  remark?: string
}

export default function RegularPurchaseCreate() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // 编辑态：路由 ?id=
  const editId = searchParams.get('id') ? Number(searchParams.get('id')) : null
  const isEdit = editId !== null

  const [form] = CompanyForm.useForm<FormValues>()
  const [submitting, setSubmitting] = useState(false)
  const [saveLoading, setSaveLoading] = useState(false)
  const [applyRemark, setApplyRemark] = useState('')
  const [applicationNo, setApplicationNo] = useState('')
  /** 保存成功后的申请单 id：新增保存后转编辑态（再次保存走 PUT） */
  const [savedId, setSavedId] = useState<number | null>(isEdit ? editId : null)
  const detailLoadedRef = useRef(false)

  // 新增态默认一行编辑态空行（编辑态回填时被 fetchDetail 覆盖）
  const [details, setDetails] = useState<DetailRow[]>([
    { key: 'row-init', goodsCode: '', goodsName: '', category: '', spec: '', quantity: '', editing: true },
  ])
  const [detailErrors, setDetailErrors] = useState<Record<string, Record<string, string>>>({})
  const [attachmentRows, setAttachmentRows] = useState<AttachmentRow[]>([])
  const [attachSelectedKeys, setAttachSelectedKeys] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)

  // 组织数据：公司下拉 + 所选公司「本部」下的部门
  const [companyOptions, setCompanyOptions] = useState<Option[]>([])
  const [allDepts, setAllDepts] = useState<DeptNode[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | undefined>(undefined)

  useEffect(() => {
    get<DeptNode[] | { list?: DeptNode[] }>(API_ENDPOINTS.SYS_DEPTS, { pageSize: 1000 })
      .then((res) => {
        const raw: unknown = res.data
        const records: DeptNode[] = Array.isArray(raw)
          ? raw
          : ((raw as { list?: DeptNode[] })?.list || [])
        setAllDepts(records)
        setCompanyOptions(
          records
            .filter((n) => n.nodeType === 'COMPANY')
            .map((n) => ({ value: n.id, label: n.deptName })),
        )
      })
      .catch(() => CompanyMessage.error('获取组织数据失败'))
  }, [])

  const deptOptions = useMemo<Option[]>(() => {
    const company = allDepts.find((d) => d.id === selectedCompanyId)
    const headquarters = (company?.children || []).find((c) => c.deptName === '本部')
    return (headquarters?.children || []).map((d) => ({ value: d.id, label: d.deptName }))
  }, [allDepts, selectedCompanyId])

  // —— 编辑回填：等公司下拉加载完成后拉详情（只执行一次）——
  const fetchDetail = useCallback(async () => {
    if (editId === null) return
    try {
      const res = await get<PurchaseDetailVO>(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${editId}`)
      if (res.code !== 200 || !res.data) {
        CompanyMessage.error(res.message || '获取申请单详情失败')
        return
      }
      const detail = res.data
      setApplicationNo(detail.applicationNo || '')
      setApplyRemark(detail.applyRemark || '')
      setSelectedCompanyId(detail.companyId)
      form.setFieldsValue({
        name: detail.name,
        company: detail.companyId,
        department: detail.departmentId,
        purchaseMode: detail.purchaseMode,
        expectDate: detail.expectDate ? dayjs(detail.expectDate) : undefined,
        budgetType: detail.budgetType,
        budgetAmount: detail.budgetAmount,
        contactPerson: detail.contactPerson,
        contactPhone: detail.contactPhone,
        purchaseForm: detail.purchaseForm,
        address: detail.receiveAddress ? findAddressValues(detail.receiveAddress.split('/')) : [],
        detailAddress: detail.detailAddress,
        purchaseType: detail.purchaseType,
        projectRatio: detail.engineeringRatio,
        remark: detail.remark,
      })
      setDetails(
        (detail.details || []).map((row, idx) => ({
          key: `row-${row.id ?? idx}`,
          goodsCode: row.goodsCode || '',
          goodsName: row.goodsName || '',
          category: row.category || '',
          spec: row.spec || '',
          quantity: row.quantity,
          editing: false,
        })),
      )
      setAttachmentRows(
        (detail.attachments || []).map((row, idx) => ({
          key: `att-${row.id ?? idx}`,
          name: row.name || '',
          url: row.url || '',
          uploadTime: formatDateTime(row.uploadTime),
        })),
      )
    } catch (error) {
      CompanyMessage.error(error instanceof Error ? error.message : '获取申请单详情失败')
    }
  }, [editId, form])

  useEffect(() => {
    if (!isEdit || detailLoadedRef.current || companyOptions.length === 0) return
    detailLoadedRef.current = true
    fetchDetail()
  }, [isEdit, companyOptions, fetchDetail])

  // —— 构建提交载荷 ——
  const buildPayload = (values: FormValues): PurchaseApplicationPayload => {
    const labels = values.address ? findAddressLabels(values.address) : []
    return {
      name: values.name,
      companyId: values.company,
      companyName: companyOptions.find((c) => c.value === values.company)?.label || '',
      departmentId: values.department,
      departmentName: deptOptions.find((d) => d.value === values.department)?.label || '',
      purchaseMode: values.purchaseMode,
      expectDate: values.expectDate ? values.expectDate.format('YYYY-MM-DD') : undefined,
      budgetType: values.budgetType,
      budgetAmount: values.budgetAmount,
      contactPerson: values.contactPerson,
      contactPhone: values.contactPhone,
      purchaseForm: values.purchaseForm,
      receiveAddress: labels.join('/'),
      detailAddress: values.detailAddress,
      purchaseType: values.purchaseType,
      engineeringRatio: values.projectRatio,
      remark: values.remark,
      applyRemark,
      details: details.map((row) => ({
        goodsCode: row.goodsCode || '',
        goodsName: row.goodsName,
        category: row.category,
        spec: row.spec || '',
        quantity: Number(row.quantity),
      })),
      attachments: attachmentRows.map((row) => ({
        name: row.name,
        url: row.url,
        uploadTime: row.uploadTime,
      })),
    }
  }

  // 持久化草稿：新增 POST / 编辑 PUT，成功返回申请单 id
  const persistDraft = async (values: FormValues): Promise<number | null> => {
    const payload = buildPayload(values)
    if (savedId !== null) {
      const res = await put(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${savedId}`, payload)
      if (res.code !== 200) {
        CompanyMessage.error(res.message || '保存失败')
        return null
      }
      return savedId
    }
    const res = await post<number>(API_ENDPOINTS.PURCHASE_APPLICATIONS, payload)
    if (res.code !== 200 || !res.data) {
      CompanyMessage.error(res.message || '保存失败')
      return null
    }
    setSavedId(res.data)
    return res.data
  }

  const checkEditingRows = (): boolean => {
    const editing = details.filter((row) => row.editing)
    if (editing.length === 0) return true
    const first = editing[0]
    CompanyMessage.warning('请先保存正在编辑的采购明细行')
    setDetailErrors((prev) => ({ ...prev, [first.key]: validateDetailRow(first) }))
    return false
  }

  // 保存草稿：校验通过 → POST/PUT → 停留本页
  const handleSaveDraft = async () => {
    if (!checkEditingRows()) return
    setSaveLoading(true)
    try {
      const values = await form.validateFields()
      const id = await persistDraft(values)
      if (id !== null) {
        CompanyMessage.success('已保存草稿')
        // 保存后展示系统生成的申请单编号
        if (!applicationNo) {
          const res = await get<PurchaseDetailVO>(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${id}`)
          if (res.code === 200 && res.data) setApplicationNo(res.data.applicationNo || '')
        }
      }
    } catch (error) {
      // 表单校验失败由字段级报错提示，无需额外 toast
      if (error instanceof Error && error.message && !('errorFields' in (error as object))) {
        CompanyMessage.error(error.message)
      }
    } finally {
      setSaveLoading(false)
    }
  }

  // 提交审批：保存成功 → PUT /{id}/submit → 跳转列表
  const handleSubmit = async () => {
    if (!checkEditingRows()) return
    setSubmitting(true)
    try {
      const values = await form.validateFields()
      const id = await persistDraft(values)
      if (id === null) return
      const res = await put(`${API_ENDPOINTS.PURCHASE_APPLICATIONS}/${id}/submit`)
      if (res.code === 200) {
        CompanyMessage.success('提交成功，已进入审批流程')
        navigate('/purchase-apply/regular')
      } else {
        CompanyMessage.error(res.message || '提交审批失败，更改已保存')
      }
    } catch (error) {
      if (error instanceof Error && error.message && !('errorFields' in (error as object))) {
        CompanyMessage.error(error.message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  // —— 采购明细：行级保存制 ——
  const addDetail = () => {
    setDetails((prev) => [
      ...prev,
      {
        key: `row-${Date.now()}`,
        goodsCode: '',
        goodsName: '',
        category: '',
        spec: '',
        quantity: '',
        editing: true,
      },
    ])
    setDetailErrors({})
  }

  const updateDetail = (key: string, field: keyof DetailRow, value: string | number) => {
    setDetails((prev) => prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)))
  }

  const saveDetailRow = (key: string) => {
    const row = details.find((r) => r.key === key)
    if (!row) return
    const errors = validateDetailRow(row)
    if (Object.keys(errors).length > 0) {
      setDetailErrors((prev) => ({ ...prev, [key]: errors }))
      return
    }
    setDetailErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    setDetails((prev) => prev.map((r) => (r.key === key ? { ...r, editing: false } : r)))
  }

  const editDetailRow = (key: string) => {
    setDetails((prev) => prev.map((r) => (r.key === key ? { ...r, editing: true } : r)))
  }

  const removeDetail = (key: string) => {
    setDetails((prev) => prev.filter((r) => r.key !== key))
    setDetailErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  // —— 明细表列定义：编辑/只读双态 + 行级报错 ——
  const detailColumns: TableProps<DetailRow>['columns'] = [
    {
      title: '商品编码',
      dataIndex: 'goodsCode',
      width: 160,
      render: (_, row) =>
        row.editing ? (
          <Input
            className="regular-purchase-create__cell-input"
            value={row.goodsCode}
            placeholder="请输入商品编码"
            onChange={(e) => updateDetail(row.key, 'goodsCode', e.target.value)}
          />
        ) : (
          row.goodsCode || '-'
        ),
    },
    {
      title: (
        <span className="regular-purchase-create__req-title">
          商品名称<span className="regular-purchase-create__req">*</span>
        </span>
      ),
      dataIndex: 'goodsName',
      width: 180,
      render: (_, row) => {
        if (!row.editing) return row.goodsName
        const error = detailErrors[row.key]?.goodsName
        return (
          <div className="regular-purchase-create__cell-edit">
            <Input
              className="regular-purchase-create__cell-input"
              value={row.goodsName}
              placeholder="请输入商品名称"
              onChange={(e) => updateDetail(row.key, 'goodsName', e.target.value)}
            />
            {error && <div className="regular-purchase-create__cell-error">{error}</div>}
          </div>
        )
      },
    },
    {
      title: (
        <span className="regular-purchase-create__req-title">
          品类<span className="regular-purchase-create__req">*</span>
        </span>
      ),
      dataIndex: 'category',
      width: 140,
      render: (_, row) => {
        if (!row.editing) return row.category
        const error = detailErrors[row.key]?.category
        return (
          <div className="regular-purchase-create__cell-edit">
            <Input
              className="regular-purchase-create__cell-input"
              value={row.category}
              placeholder="请输入品类"
              onChange={(e) => updateDetail(row.key, 'category', e.target.value)}
            />
            {error && <div className="regular-purchase-create__cell-error">{error}</div>}
          </div>
        )
      },
    },
    {
      title: '规格型号',
      dataIndex: 'spec',
      width: 180,
      render: (_, row) =>
        row.editing ? (
          <Input
            className="regular-purchase-create__cell-input"
            value={row.spec}
            placeholder="请输入规格型号"
            onChange={(e) => updateDetail(row.key, 'spec', e.target.value)}
          />
        ) : (
          row.spec || '-'
        ),
    },
    {
      title: (
        <span className="regular-purchase-create__req-title">
          数量<span className="regular-purchase-create__req">*</span>
        </span>
      ),
      dataIndex: 'quantity',
      width: 120,
      render: (_, row) => {
        if (!row.editing) return row.quantity === '' ? '-' : row.quantity
        const error = detailErrors[row.key]?.quantity
        return (
          <div className="regular-purchase-create__cell-edit">
            <InputNumber
              className="regular-purchase-create__cell-input"
              value={row.quantity === '' ? undefined : Number(row.quantity)}
              placeholder="请输入数量"
              min={1}
              precision={0}
              onChange={(value) => updateDetail(row.key, 'quantity', value ?? '')}
            />
            {error && <div className="regular-purchase-create__cell-error">{error}</div>}
          </div>
        )
      },
    },
    {
      title: '操作',
      width: 110,
      onHeaderCell: () => ({ style: ACTION_COLUMN_HEADER_STYLE }),
      render: (_, row) =>
        row.editing ? (
          <ActionCell
            buttons={[
              { key: 'save', label: '保存', onClick: () => saveDetailRow(row.key) },
              {
                key: 'delete',
                label: '删除',
                confirm: true,
                confirmTitle: '确定删除该明细行吗？',
                onClick: () => removeDetail(row.key),
              },
            ]}
          />
        ) : (
          <ActionCell
            buttons={[
              { key: 'edit', label: '编辑', onClick: () => editDetailRow(row.key) },
              {
                key: 'delete',
                label: '删除',
                confirm: true,
                confirmTitle: '确定删除该明细行吗？',
                onClick: () => removeDetail(row.key),
              },
            ]}
          />
        ),
    },
  ]

  // —— 附件：真实上传（FILE_UPLOAD，响应 data 为 URL）——
  const handleUploadFile = async (file: File) => {
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      // Content-Type 置空交由浏览器自动生成 multipart boundary（request 实例默认 JSON 会破坏 multipart）
      const res = await post<string>(API_ENDPOINTS.FILE_UPLOAD, formData, {
        headers: { 'Content-Type': undefined },
      })
      if (res.code === 200 && res.data) {
        setAttachmentRows((prev) => [
          ...prev,
          {
            key: `att-${Date.now()}`,
            name: file.name,
            url: res.data as string,
            uploadTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          },
        ])
      } else {
        CompanyMessage.error(res.message || '上传失败')
      }
    } catch (error) {
      CompanyMessage.error(error instanceof Error ? error.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handleBack = useSmartBack('/purchase-apply/regular')

  return (
    <div className="regular-purchase-create">
      <FormPageTemplate
        title={isEdit ? '编辑常规采购' : '新增常规采购'}
        showBack
        onBack={handleBack}
        submitText="提交"
        submitLoading={submitting}
        onSubmit={handleSubmit}
        onCancel={handleBack}
        footer={
          <div className="regular-purchase-create__footer">
            <Space>
              <CompanyButton onClick={handleBack}>取消</CompanyButton>
              <CompanyButton loading={saveLoading} onClick={handleSaveDraft}>
                保存
              </CompanyButton>
              <CompanyButton type="primary" loading={submitting} onClick={handleSubmit}>
                提交
              </CompanyButton>
            </Space>
          </div>
        }
      >
        <SectionTitle title="申请信息" />
        <CompanyForm layout="horizontal" labelAlign="right" component="div" className="regular-purchase-create__form" style={{ marginTop: 8 }}>
          <CompanyRow gutter={24}>
            <CompanyCol span={6}>
              <CompanyForm.Item label="申请单编码">
                <Input value={applicationNo || '系统自动生成'} disabled />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="申请单类型">
                <Input value="常规采购" disabled />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={24}>
              <CompanyForm.Item label="申请备注">
                <TextArea
                  value={applyRemark}
                  onChange={(e) => setApplyRemark(e.target.value)}
                  placeholder="请输入申请备注"
          rows={2}
                  maxLength={500}
                />
              </CompanyForm.Item>
            </CompanyCol>
          </CompanyRow>
        </CompanyForm>

        <SectionTitle title="采购申请" />
        <CompanyForm form={form} layout="horizontal" labelAlign="right" requiredMark component="div" className="regular-purchase-create__form" style={{ marginTop: 8 }}>
          <CompanyRow gutter={24}>
            <CompanyCol span={6}>
              <CompanyForm.Item label="采购申请名称" name="name" rules={[{ required: true, message: '请输入采购申请名称' }]}>
                <Input placeholder="请输入采购申请名称" maxLength={100} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="项目所属公司" name="company" rules={[{ required: true, message: '请选择项目所属公司' }]}>
                <Select
                  placeholder="请选择项目所属公司"
                  options={companyOptions}
                  showSearch
                  optionFilterProp="label"
                  onChange={(value: number) => {
                    setSelectedCompanyId(value)
                    form.setFieldValue('department', undefined)
                  }}
                />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="项目所属部门" name="department" rules={[{ required: true, message: '请选择项目所属部门' }]}>
                <Select
                  placeholder="请选择项目所属部门"
                  options={deptOptions}
                  disabled={!selectedCompanyId}
                  showSearch
                  optionFilterProp="label"
                />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="采购模式" name="purchaseMode" rules={[{ required: true, message: '请选择采购模式' }]}>
                <Select placeholder="请选择采购模式" options={PURCHASE_MODE_OPTIONS} />
              </CompanyForm.Item>
            </CompanyCol>
          </CompanyRow>
          <CompanyRow gutter={24}>
            <CompanyCol span={6}>
              <CompanyForm.Item label="期望到货日期" name="expectDate">
                <DatePicker style={{ width: '100%' }} placeholder="请选择期望到货日期" />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="预算类型" name="budgetType">
                <Radio.Group options={BUDGET_TYPE_OPTIONS} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="预算含税总金额（元）" name="budgetAmount">
                <InputNumber
                  style={{ width: '100%' }}
                  placeholder="请输入预算含税总金额"
                  min={0}
                  precision={2}
                  formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(value) => Number(value?.replace(/,/g, '') || 0) as 0}
                />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="采购类型" name="purchaseType">
                <Input placeholder="请输入采购类型" maxLength={50} />
              </CompanyForm.Item>
            </CompanyCol>
          </CompanyRow>
          <CompanyRow gutter={24}>
            <CompanyCol span={6}>
              <CompanyForm.Item label="联系人" name="contactPerson">
                <Input placeholder="请输入联系人" maxLength={50} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="联系电话" name="contactPhone">
                <Input placeholder="请输入联系电话" maxLength={20} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="采购形式" name="purchaseForm">
                <Select placeholder="请选择采购形式" options={PURCHASE_FORM_OPTIONS} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="收货地址" name="address">
                <Cascader options={ADDRESS_OPTIONS} placeholder="请选择省 / 市 / 区" />
              </CompanyForm.Item>
            </CompanyCol>
          </CompanyRow>
          <CompanyRow gutter={24}>
            <CompanyCol span={6}>
              <CompanyForm.Item label="详细地址" name="detailAddress">
                <Input placeholder="请输入详细地址" maxLength={200} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={6}>
              <CompanyForm.Item label="工程类占比" name="projectRatio">
                <Input placeholder="请输入工程类占比" maxLength={16} />
              </CompanyForm.Item>
            </CompanyCol>
            <CompanyCol span={24}>
              <CompanyForm.Item label="备注" name="remark">
                <TextArea placeholder="请输入备注" rows={2} maxLength={500} />
              </CompanyForm.Item>
            </CompanyCol>
          </CompanyRow>
        </CompanyForm>

        <SectionTitle title="采购明细清单" />
        {/* 明细表格：行级保存制（编辑/只读双态 + 行级报错，报错文案在控件下方） */}
        <CompanyTable
          className="regular-purchase-create__edit-table"
          columns={detailColumns}
          dataSource={details}
          rowKey="key"
          pagination={false}
        />
        <CompanyButton
          className="regular-purchase-create__add-btn"
          type="dashed"
          block
          icon={<PlusOutlined />}
          onClick={addDetail}
        >
          添加
        </CompanyButton>

        <div className="regular-purchase-create__section-head">
          <SectionTitle title="附件" />
          <Upload
            accept=".doc,.docx,.xls,.xlsx,.csv,.pdf,.png,.jpg,.jpeg,.gif,.webp"
            showUploadList={false}
            beforeUpload={(file) => {
              void handleUploadFile(file)
              return false
            }}
            disabled={uploading}
          >
            <CompanyButton type="link" icon={<UploadOutlined />} loading={uploading}>
              上传附件
            </CompanyButton>
          </Upload>
        </div>
        <CompanyTable
          className="regular-purchase-create__attach-table"
          rowKey="key"
          dataSource={attachmentRows}
          columns={attachColumns}
          pagination={false}
          rowSelection={{
            selectedRowKeys: attachSelectedKeys,
            onChange: (keys) => setAttachSelectedKeys(keys as string[]),
          }}
          locale={{ emptyText: '暂无附件' }}
        />
      </FormPageTemplate>
    </div>
  )
}
