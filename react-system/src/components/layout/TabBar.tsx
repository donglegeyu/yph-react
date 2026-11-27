import { useCallback, useEffect, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { CompanyMultiTabs, SvgIcon } from '@donglegeyu/company-ui'
import type { MultiTabItem, MultiTabSearchOption } from '@donglegeyu/company-ui'
import { useAppStore } from '@/store/app'
import './TabBar.scss'

/** AI 助手页签按钮：对齐组件库 AdminLayoutTemplate 内置的 admin-layout-ai-tab（页签同视觉，排在动作区末尾）；
 * 面板打开后隐藏自身，面板自带关闭入口；开合走 store（与页签/路由解耦），流式期间仅本组件重渲染 */
function AiAssistantTrigger() {
  const aiPanelOpen = useAppStore((s) => s.aiPanelOpen)
  const setAiPanelOpen = useAppStore((s) => s.setAiPanelOpen)
  if (aiPanelOpen) return null
  return (
    <button
      type="button"
      className="ai-assistant-tab"
      aria-label="打开 AI 智能助手面板"
      onClick={() => setAiPanelOpen(true)}
    >
      <SvgIcon name="writing-fluently" size={15} />
      <span>AI 智能助手</span>
    </button>
  )
}

export default function TabBar() {
  const navigate = useNavigate()
  const location = useLocation()

  const tabs = useAppStore((s) => s.tabs)
  const activeTabKey = useAppStore((s) => s.activeTabKey)
  const setActiveTabKey = useAppStore((s) => s.setActiveTabKey)
  const secondMenusMap = useAppStore((s) => s.secondMenusMap)
  const syncMenuState = useAppStore((s) => s.syncMenuState)
  const getMenuLabelByKey = useAppStore((s) => s.getMenuLabelByKey)
  const getMenuLabelByPath = useAppStore((s) => s.getMenuLabelByPath)
  const businessMenus = useAppStore((s) => s.businessMenus)
  const selectFirstMenu = useAppStore((s) => s.selectFirstMenu)

  const isHome = location.pathname === '/home' || location.pathname === '/'

  // 页签列表溢出时，把激活页签滚入可视区域（组件库 CompanyMultiTabs 的列表是
  // overflow-x:auto 且隐藏滚动条，内部无自动滚动逻辑，需业务侧联动）
  useEffect(() => {
    const list = document.querySelector<HTMLElement>('.company-multi-tabs__list')
    if (!list) return
    const activeEl = list.querySelector<HTMLElement>('.company-multi-tabs__item.is-active')
    if (!activeEl) return
    const itemLeft = activeEl.offsetLeft
    const itemRight = itemLeft + activeEl.offsetWidth
    if (itemLeft < list.scrollLeft || itemRight > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: itemLeft - 12, behavior: 'smooth' })
    }
  }, [activeTabKey, tabs, location.pathname])

  useEffect(() => {
    // 用 window.location.pathname 而非渲染闭包的 location.pathname：
    // navigate() 在 react-router v7 中走 startTransition，pathname state 延后提交；
    // 而 openTab（zustand，同步）会先于 transition 提交触发本 effect（tabs 依赖变化），
    // 此时闭包 pathname 仍是旧路由，会 find 命中旧 tab 并把 activeTabKey/activeKey
    // 拉回旧菜单，导致二级栏高亮先跳回旧项、transition 提交后再跳回新项（视觉闪烁）。
    // navigate 会同步执行 history.pushState，window.location.pathname 始终是最新路由。
    const currentPath = window.location.pathname
    if (currentPath === '/home' || currentPath === '/') {
      setActiveTabKey('')
    } else {
      const tab = tabs.find((t) => t.path === currentPath)
      if (tab) {
        setActiveTabKey(tab.key)
        const keys = Object.keys(secondMenusMap)
        if (keys.length > 0) {
          useAppStore.getState().syncMenuState(tab.key, tab.path)
        }
      }
    }
  }, [location.pathname, tabs, setActiveTabKey, secondMenusMap])

  const getTabLabel = useCallback(
    (key: string, fallback: string, path?: string) => {
      const label = getMenuLabelByKey(key) || (path ? getMenuLabelByPath(path) : null)
      return label || fallback
    },
    [getMenuLabelByKey, getMenuLabelByPath]
  )

  const goHome = useCallback(() => {
    setActiveTabKey('')
    useAppStore.setState({ activeFirstMenu: 'home', activeKey: '', expandedKeys: [], secondSidebarHovered: false })
    navigate('/home')
  }, [navigate, setActiveTabKey])

  const goTab = useCallback(
    (tab: { key: string; path: string }) => {
      setActiveTabKey(tab.key)

      const isMenuPath = Object.values(secondMenusMap).some((menus) =>
        menus.some(
          (menu) =>
            menu.path === tab.path ||
            menu.children?.some((child) => child.path === tab.path)
        )
      )

      if (isMenuPath) {
        syncMenuState(tab.key, tab.path)
      } else {
        useAppStore.setState({ activeFirstMenu: '', activeKey: '', expandedKeys: [], secondSidebarHovered: false })
      }

      navigate(tab.path)
    },
    [navigate, secondMenusMap, syncMenuState, setActiveTabKey]
  )

  const handleCloseTab = useCallback(
    (key: string) => {
      const next = useAppStore.getState().closeTab(key)
      if (next) {
        goTab(next)
      }
    },
    [goTab]
  )

  // 搜索数据源：业务菜单树（一级模块 + 叶子菜单），对齐组件库 AdminLayoutTemplate.collectSearchOptions
  const searchOptions = useMemo<MultiTabSearchOption[]>(() => {
    const list: MultiTabSearchOption[] = []
    const walk = (items: typeof businessMenus) => {
      items.forEach((menu) => {
        list.push({ key: menu.key, label: menu.label, path: menu.path })
        if (menu.children?.length) walk(menu.children as typeof businessMenus)
      })
    }
    walk(businessMenus)
    return list
  }, [businessMenus])

  // 搜索选中：模块级菜单（无 path）只切换一级高亮；叶子菜单开页签导航（对齐 AdminLayoutTemplate.handleMenuClick）
  const handleSearchSelect = useCallback(
    (option: MultiTabSearchOption) => {
      const menu = businessMenus.find((m) => m.key === option.key)
      if (menu && menu.children?.length) {
        selectFirstMenu(menu.key)
        return
      }
      if (option.path) {
        goTab({ key: option.key, path: option.path })
      }
    },
    [businessMenus, goTab, selectFirstMenu]
  )

  const multiTabItems = useMemo<MultiTabItem[]>(
    () =>
      tabs
        .filter((t) => t.key !== 'home')
        .map((tab) => ({
          key: tab.key,
          label: getTabLabel(tab.key, tab.label, tab.path),
          path: tab.path,
        })),
    [tabs, getTabLabel]
  )

  const handleChange = useCallback(
    (key: string, tab: MultiTabItem) => {
      goTab({ key, path: tab.path ?? '' })
    },
    [goTab]
  )

  // 「更多页签」下拉与全屏切换由 CompanyMultiTabs 内置动作区接管（showFullscreen 开启），
  // 业务侧不再自拼全屏图标（2.15.0 精选图标表已无 fullscreen 键，且内置按钮带状态切换）

  return (
    <CompanyMultiTabs
      tabs={multiTabItems}
      activeKey={activeTabKey}
      onChange={handleChange}
      onClose={(key) => handleCloseTab(key)}
      homeTab={{ key: 'home', label: '首页' }}
      isHomeActive={isHome || activeTabKey === ''}
      onHomeClick={goHome}
      searchOptions={searchOptions}
      onSearchSelect={handleSearchSelect}
      showFullscreen
      extra={<AiAssistantTrigger />}
    />
  )
}
