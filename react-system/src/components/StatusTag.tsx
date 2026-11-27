import { theme } from 'antd'
import type { CSSProperties } from 'react'
import { CompanyTag } from '@donglegeyu/company-ui'
import type { StatusConfig, StatusTagColor } from '@/hooks/useStatusMap'

interface StatusTagProps {
  /** 来自 useStatusMap 的 getStatusConfig(status) 返回值 */
  config?: StatusConfig
}

/**
 * 统一状态标签（用于 DetailPageTemplate tags 行）：
 * 版式复用组件库 dpt-tag-default（字号/行高/内边距/圆角与详情页其他标签完全一致），
 * 底/边/字三色用 antd 主题 token 的语义色覆盖，保证与列表页语义一致、颜色跟随组件库主题。
 * 未注册状态（config 为空）时不渲染。
 */
export function StatusTag({ config }: StatusTagProps) {
  const { token } = theme.useToken()

  if (!config) return null

  const semanticStyle: Record<StatusTagColor, CSSProperties> = {
    success: { color: token.colorSuccess, background: token.colorSuccessBg, borderColor: token.colorSuccessBorder },
    error: { color: token.colorError, background: token.colorErrorBg, borderColor: token.colorErrorBorder },
    warning: { color: token.colorWarning, background: token.colorWarningBg, borderColor: token.colorWarningBorder },
    processing: { color: token.colorPrimary, background: token.colorPrimaryBg, borderColor: token.colorPrimaryBorder },
    default: {},
  }

  return (
    <CompanyTag className="dpt-tag-default" style={semanticStyle[config.color]}>
      {config.text}
    </CompanyTag>
  )
}
