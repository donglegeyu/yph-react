import { useLayoutEffect, useRef, useState } from 'react'

/**
 * 让元素最小高度充满视口剩余空间（常用于「左筛选卡 + 右结果区」两列布局，
 * 使左侧卡片在内容不足时仍撑满可视区高度）。
 * 返回 ref（挂到目标元素）与 minHeight（窗口缩放时自动重算）。
 * @param offset 元素底部需要预留的间距（如页面底部 padding），不传则贴到视口底
 * @param recomputeKey 变化时触发重算（如页签切换；元素处于隐藏态时跳过计算，避免 top 失真）
 */
export function useFillViewportHeight<T extends HTMLElement>(offset = 0, recomputeKey?: unknown) {
  const ref = useRef<T>(null)
  const [minHeight, setMinHeight] = useState<number>()

  useLayoutEffect(() => {
    const update = () => {
      const el = ref.current
      // display:none 下 getBoundingClientRect().top 恒为 0，会把 minHeight 固化成整个视口高
      if (!el || el.offsetParent === null) return
      setMinHeight(window.innerHeight - el.getBoundingClientRect().top - offset)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [offset, recomputeKey])

  return { ref, minHeight }
}
