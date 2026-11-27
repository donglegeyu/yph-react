import type { ReactNode } from 'react'

/** 消息内容「页面名」→ 路由映射（白名单；后续新模板提到其他页面时在此扩充） */
export const CONTENT_PAGE_LINKS: Record<string, string> = {
  我的申请: '/approval/my-apply',
}

/** 模板编码 → 固定下钻入口（弹层条目右下角链接渲染为「前往“页面名”」）。
 * 入口挂在消息体上、不依赖正文关键词——两行截断可能把「我的申请」吃掉导致没有入口 */
export const TEMPLATE_ROUTE_MAP: Record<string, { route: string; label: string }> = {
  approval_todo: { route: '/approval/todo', label: '待办任务' },
  approval_result: { route: '/approval/my-apply', label: '我的申请' },
}

/** 消息内容渲染：命中映射的「页面名」渲染为可点击跳转链接，其余原样输出。
 * 链接点击内置 stopPropagation——外层是可点击条目（如铃铛弹层消息项）时不会触发条目自身的下钻 */
export function renderContentWithLinks(
  content: string,
  onNavigate: (path: string) => void,
  linkColor: string,
): ReactNode[] {
  return content.split(/(「[^」]+」)/g).map((part, idx) => {
    const route = CONTENT_PAGE_LINKS[part.slice(1, -1)]
    if (route) {
      return (
        <span
          key={idx}
          className="inline-page-link"
          style={{ color: linkColor }}
          onClick={(e) => {
            e.stopPropagation()
            onNavigate(route)
          }}
        >
          {part}
        </span>
      )
    }
    return <span key={idx}>{part}</span>
  })
}
