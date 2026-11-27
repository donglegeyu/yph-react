import { CompanyDescriptions, CompanyEmpty } from '@donglegeyu/company-ui'

interface GenericFormRendererProps {
  formData: Record<string, unknown>
}

/** 安全解析审批发起时的表单 JSON 快照（非对象/异常返回空对象） */
export function parseFormData(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

/** 复杂值（对象/数组）以格式化 JSON 展示，空值显示占位符 */
function renderValue(value: unknown) {
  if (value == null || value === '') return '-'
  if (typeof value === 'object') {
    return (
      <pre
        style={{
          margin: 0,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          fontSize: 12,
          lineHeight: '20px',
        }}
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    )
  }
  return <>{String(value)}</>
}

/**
 * 通用表单快照渲染器：与「审批信息」区一致的描述列表形态，
 * 键值同行、三列栅格，无对应业务详情页的类型（如域申请）走此兜底。
 */
export function GenericFormRenderer({ formData }: GenericFormRendererProps) {
  const entries = Object.entries(formData).filter(([key]) => key.trim() !== '')

  if (!entries.length) {
    return <CompanyEmpty image={CompanyEmpty.PRESENTED_IMAGE_SIMPLE} description="无表单内容" />
  }

  return (
    <CompanyDescriptions
      column={3}
      size="small"
      items={entries.map(([key, value], index) => ({
        key: `${key}-${index}`,
        label: key,
        children: renderValue(value),
      }))}
    />
  )
}
