import { useEffect, useState } from 'react'
import { theme } from 'antd'
import { useNavigate } from 'react-router-dom'
import {
  CompanyCard,
  CompanyEmpty,
  CompanyMessage,
  CompanySpin,
  CompanyTag,
  PageTitle,
  PageTitleActions,
} from '@donglegeyu/company-ui'
import { fetchStartEntries, type StartEntryItem } from './api'
import { useAppStore } from '@/store/app'
import type { NavMenu } from '@/types'
import './ApprovalStart.scss'

export default function ApprovalStart() {
  const [loading, setLoading] = useState(true)
  const [entries, setEntries] = useState<StartEntryItem[]>([])
  const navigate = useNavigate()
  const { token } = theme.useToken()
  const allMenus = useAppStore((s) => s.allMenus)

  // entry_path → 完整中文菜单链路（如 工匠中心/工匠管理/工匠申请）：
  // 在原始菜单树按 path（去查询参数）找节点，未注册的子页面按最长 path 前缀兜底，再沿 parentId 回溯到根
  const resolveMenuLabel = (entryPath: string): string | null => {
    const pathname = entryPath.split('?')[0]
    const flat: NavMenu[] = []
    const walk = (items: NavMenu[]) => {
      for (const item of items) {
        flat.push(item)
        if (item.children?.length) walk(item.children)
      }
    }
    walk(allMenus)
    const target =
      flat.find((m) => m.path === pathname) ??
      flat
        .filter((m) => m.path && pathname.startsWith(m.path))
        .sort((a, b) => (b.path?.length ?? 0) - (a.path?.length ?? 0))[0]
    if (!target) return null
    const byId = new Map(flat.filter((m) => m.id != null).map((m) => [m.id, m]))
    const chain: string[] = []
    let cur: NavMenu | undefined = target
    const visited = new Set<number>()
    while (cur && cur.id != null && !visited.has(cur.id)) {
      visited.add(cur.id)
      chain.unshift(cur.label)
      cur = cur.parentId != null ? byId.get(cur.parentId) : undefined
    }
    return chain.join('/') || null
  }

  useEffect(() => {
    let ignore = false
    fetchStartEntries()
      .then((res) => {
        if (ignore) return
        if (res.code === 200 && res.data) {
          setEntries(res.data)
        } else {
          CompanyMessage.error(res.message || '审批入口加载失败')
        }
      })
      .catch(() => {
        if (!ignore) CompanyMessage.error('审批入口加载失败')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  const handleOpen = (entry: StartEntryItem) => {
    if (!entry.enabled || !entry.entryPath) return
    navigate(entry.entryPath)
  }

  return (
    <CompanySpin spinning={loading}>
      <div className="approval-start">
        <PageTitle
          title="发起审批"
          actions={
            <PageTitleActions>
              <PageTitleActions.Text>查看我的发起审批的进度，前往</PageTitleActions.Text>
              <PageTitleActions.Link
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/approval/mine');
                }}
              >
                我发起的
              </PageTitleActions.Link>
            </PageTitleActions>
          }
        />

        {entries.length === 0 && !loading ? (
          <CompanyEmpty description="暂未接入任何审批业务，请先在业务流程配置中添加绑定" />
        ) : (
          <div className="approval-start__grid">
            {entries.map((entry) => {
              const bound = entry.enabled && !!entry.processKey
              const clickable = bound && !!entry.entryPath
              return (
                <CompanyCard
                  key={entry.businessType}
                  hoverable={clickable}
                  className={`approval-start__card${clickable ? '' : ' approval-start__card--disabled'}`}
                  onClick={() => handleOpen(entry)}
                  styles={{ body: { padding: 20 } }}
                >
                  <div className="approval-start__card-head">
                    <span className="approval-start__card-name">{entry.businessName || entry.businessType}</span>
                    {entry.runningCount > 0 && (
                      <span className="approval-start__card-count">{entry.runningCount} 进行中</span>
                    )}
                  </div>
                  <div className="approval-start__card-meta">
                    {!entry.processKey ? (
                      <CompanyTag color="warning">未绑定流程</CompanyTag>
                    ) : !entry.enabled ? (
                      <CompanyTag color="warning">已停用</CompanyTag>
                    ) : (
                      <CompanyTag color={entry.approvalMode === 'optional' ? 'default' : 'processing'}>
                        {entry.approvalMode === 'optional' ? '可免审' : '必审'}
                      </CompanyTag>
                    )}
                    <code className="approval-start__card-type">{entry.businessType}</code>
                  </div>
                  <div className="approval-start__card-path" style={{ color: token.colorTextTertiary }}>
                    <span className="approval-start__card-path-label">页面路径</span>
                    {clickable ? (
                      <span className="approval-start__card-path-value">
                        {resolveMenuLabel(entry.entryPath!) ?? entry.entryPath}
                      </span>
                    ) : (
                      <span className="approval-start__card-path-value">未配置</span>
                    )}
                  </div>
                </CompanyCard>
              )
            })}
          </div>
        )}
      </div>
    </CompanySpin>
  )
}
