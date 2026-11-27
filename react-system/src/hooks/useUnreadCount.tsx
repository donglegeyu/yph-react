import { useCallback, useEffect, useRef } from 'react'
import { App, theme } from 'antd'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '@/store/app'
import { API_ENDPOINTS } from '@/constants/api'
import { get, put } from '@/utils/request'
import { TEMPLATE_ROUTE_MAP } from '@/utils/notifyContent'

const POLL_INTERVAL = 60_000

/** 新消息检测状态（模块级）：铃铛与收件箱页两处挂载各自起 60s 定时器，
 * 基线/去重必须跨实例共享，否则同一批新消息会重复弹通知 */
let lastUnread: number | null = null
let announcing = false
const shownIds = new Set<number>()

interface NotifyRecentItem {
  id: number
  templateCode: string | null
  title: string
  content: string
  readStatus: number
}

/** 未读消息数轮询：登录后每 60s 拉一次 unread-count，未登录不轮询；
 * 计数写入全局 store（铃铛 TabBar 与收件箱页共用同一真相源，已读操作后即时联动）；
 * 计数较上次增加时拉最近 3 条消息，对未弹过的未读弹通知提醒框（CompanyNotification），
 * 首次加载只建基线不弹（避免刷新页面把存量未读轰炸一遍）；
 * 静默失败（网络异常/未登录）不打扰用户，暴露 refreshUnreadCount 供已读操作后立即刷新 */
export function useUnreadCount() {
  const setUnreadCount = useAppStore((s) => s.setUnreadCount)
  const navigate = useNavigate()
  const { notification } = App.useApp()
  const { token } = theme.useToken()
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const announceRef = useRef<() => Promise<void>>(async () => {})
  const fetchCountRef = useRef<() => Promise<void>>(async () => {})

  /** 通知跳转统一入口：navigate + 未读条目标记已读并刷新计数（与铃铛条目行为一致） */
  const goItem = useCallback(
    (item: NotifyRecentItem, path?: string) => {
      navigate(path ?? `/message-center?focus=${item.id}`)
      if (item.readStatus === 0) {
        put(`${API_ENDPOINTS.NOTIFY_MESSAGES}/read/${item.id}`)
          .then(fetchCountRef.current)
          .catch(() => {
            /* 静默失败，不阻断跳转 */
          })
      }
    },
    [navigate],
  )

  const fetchCount = useCallback(async () => {
    try {
      const res = await get<number>(API_ENDPOINTS.NOTIFY_MESSAGES_UNREAD_COUNT)
      if (res.code === 200) {
        const next = res.data ?? 0
        setUnreadCount(next)
        if (next === 0) shownIds.clear()
        if (lastUnread !== null && next > lastUnread) announceRef.current()
        lastUnread = next
      }
    } catch {
      // 静默失败
    }
  }, [setUnreadCount])

  /** 弹新消息通知（每次轮询最多 3 条，shownIds 保证跨轮询/跨实例不重复）；
   * 描述为纯文本内容 + 右下角「前往“页面名”」模板下钻入口（14px）；
   * 点击通知体 = 跳收件箱定位该条；通知实例必须经 App.useApp() 获取——
   * 静态 CompanyNotification.info() 不消费品牌主题 */
  const announceNewMessages = useCallback(async () => {
    if (announcing) return
    announcing = true
    try {
      const res = await get<{ list: NotifyRecentItem[] }>(API_ENDPOINTS.NOTIFY_MESSAGES_MY, {
        pageNum: 1,
        pageSize: 3,
      })
      if (res.code === 200) {
        const fresh = (res.data?.list || [])
          .filter((it) => it.readStatus === 0 && !shownIds.has(it.id))
          .slice(0, 3)
        fresh.forEach((item) => {
          shownIds.add(item.id)
          const drill = item.templateCode ? TEMPLATE_ROUTE_MAP[item.templateCode] : undefined
          notification.info({
            message: item.title,
            description: (
              <>
                <div>{item.content}</div>
                {drill && (
                  <div
                    style={{
                      paddingTop: 4,
                      fontSize: 14,
                      textAlign: 'right',
                      color: token.colorPrimary,
                      cursor: 'pointer',
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      goItem(item, drill.route)
                    }}
                  >
                    {`前往“${drill.label}”`}
                  </div>
                )}
              </>
            ),
            duration: 6,
            onClick: () => goItem(item),
          })
        })
      }
    } catch {
      // 静默失败
    } finally {
      announcing = false
    }
  }, [goItem, notification, token])

  useEffect(() => {
    fetchCountRef.current = fetchCount
    announceRef.current = announceNewMessages
  }, [fetchCount, announceNewMessages])

  useEffect(() => {
    const authToken = localStorage.getItem('token')
    if (!authToken) return undefined
    fetchCount()
    timerRef.current = setInterval(fetchCount, POLL_INTERVAL)
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [fetchCount])

  return { refreshUnreadCount: fetchCount }
}
