/**
 * AppSidebar —— 自研侧边栏（FirstSidebar/SecondSidebar）到组件库 CompanySidebar 的桥接层。
 *
 * 职责：
 * 1. store 状态 → CompanySidebar 受控 props 映射（图标经 getMenuIconName 翻译后包 iconNode，
 *    绕过组件库 resolveMenuIcons 白名单回退，保证菜单管理配置的图标生效）
 * 2. 复刻旧组件的回调逻辑（域切换链、叶子点击、登出、固定切换、收藏、自定义导航持久化）
 * 3. 迁移旧 SecondSidebar 的 location effect（路径反查 + 动态详情页特例）
 *
 * hover 预切换、更多菜单抽屉、自定义导航面板、二级栏渲染均由 CompanySidebar 内部接管。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CompanyAccountSwitcher, CompanyMessage, CompanySidebar, SvgIcon } from '@donglegeyu/company-ui'
import type { CompanyAccountItem, SidebarFavoriteItem, SidebarMenuItem, SidebarUserInfo } from '@donglegeyu/company-ui'
import { useAppStore } from '@/store/app'
import {
  getCurrentAccountId,
  isAccountExpired,
  listAccounts,
  removeAccount,
  removeCurrentAccount,
  switchToAccount,
  upsertCurrentAccount,
} from '@/utils/accounts'
import type { SavedAccount } from '@/utils/accounts'
import NotifyBell from './NotifyBell'
import type { Domain } from '@/types'
import { useDomains, useSysUsers } from '@/hooks'
import { formatDomainLabels } from '@/hooks/useDomainPermission'
import { getMenuIconName as getIconName } from '@/constants/menuIconMap'
import logoImg from '@/assets/logo-dl.svg'
import nullSvg from '@/assets/null.svg'

const VISIBLE_MENU_COUNT = 6

export default function AppSidebar() {
  const navigate = useNavigate()
  const location = useLocation()

  const businessMenus = useAppStore((s) => s.businessMenus)
  const secondMenusMap = useAppStore((s) => s.secondMenusMap)
  const firstMenus = useAppStore((s) => s.firstMenus)
  const systemBottomMenus = useAppStore((s) => s.systemBottomMenus)
  const customNavMenus = useAppStore((s) => s.customNavMenus)
  const favorites = useAppStore((s) => s.favorites)
  const activeFirstMenu = useAppStore((s) => s.activeFirstMenu)
  const activeKey = useAppStore((s) => s.activeKey)
  const expandedKeys = useAppStore((s) => s.expandedKeys)
  const secondSidebarFixed = useAppStore((s) => s.secondSidebarFixed)
  const userInfo = useAppStore((s) => s.userInfo)
  const menusLoaded = useAppStore((s) => s.menusLoaded)

  const [domains, setDomains] = useState<Domain[]>([])
  const [currentDomainId, setCurrentDomainId] = useState<number | null>(null)
  const { fetchAllDomains } = useDomains()
  const { fetchUserDomains } = useSysUsers()

  /* ---------------- 数据映射 ---------------- */

  // MenuItem → SidebarMenuItem：icon 经项目映射表翻译后包成 iconNode，
  // 组件库对 iconNode 不做白名单校验，菜单管理配置什么就渲染什么
  const toSidebarItem = useCallback((menu: any): SidebarMenuItem => ({
    key: menu.key,
    label: menu.label,
    path: menu.path,
    icon: menu.icon,
    iconNode: <SvgIcon href={getIconName(menu.icon)} className="menu-icon" />,
    children: menu.children?.map((child: any) => toSidebarItem(child)),
    hasChildren: (menu.children?.length ?? 0) > 0,
  }), [])

  const mappedFirstMenus = useMemo(() => firstMenus.map(toSidebarItem), [firstMenus, toSidebarItem])
  const mappedBusinessMenus = useMemo(() => businessMenus.map(toSidebarItem), [businessMenus, toSidebarItem])
  // 系统底部菜单里带子菜单的项（如审批中心）在功能上是菜单组：旧自研 SecondSidebar 的
  // 二级栏内容取自 secondMenusMap[activeFirstMenu]（含系统底部菜单），组件库则只从
  // businessMenus 树按 displayFirstMenu 派生。把它们追加到 businessMenus 末尾即可让
  // 二级栏恢复旧语义；追加项位于 visibleMenuCount 切片之外不进中部业务菜单区，
  // 「更多」抽屉走 customNavMenus（store 已剔除系统菜单）也不会重复出现
  const mappedSidebarBusinessMenus = useMemo(() => {
    const extras = systemBottomMenus
      .filter((m) => (secondMenusMap[m.key]?.length ?? 0) > 0)
      .map((m) => toSidebarItem({ ...m, children: secondMenusMap[m.key] }))
    return extras.length > 0 ? [...mappedBusinessMenus, ...extras] : mappedBusinessMenus
  }, [mappedBusinessMenus, systemBottomMenus, secondMenusMap, toSidebarItem])
  const mappedSystemBottomMenus = useMemo(() => systemBottomMenus.map(toSidebarItem), [systemBottomMenus, toSidebarItem])
  const mappedCustomNavMenus = useMemo(() => customNavMenus.map(toSidebarItem), [customNavMenus, toSidebarItem])
  const mappedFavorites = useMemo<SidebarFavoriteItem[]>(() =>
    favorites.map((f) => ({
      menuKey: f.menuKey,
      menuLabel: f.menuLabel,
      menuPath: f.menuPath,
      sort: f.sort,
    })), [favorites])

  // 一级栏高亮派生（复刻旧 FirstSidebar 本地 activeKey 语义）：
  // 系统菜单区（home/favorites）高亮由组件库按 activeKey 判定，需按 pathname 补齐；
  // 业务区由 activeFirstMenu 驱动，叶子选中时传叶子 key 不影响一级高亮。
  // 在 /home（或 /favorites）点击业务一级菜单后、URL 尚未离开的过渡态里，
  // 业务选中优先于 URL 推导的系统菜单高亮，避免两组 props 打架造成双选中
  const displayActiveKey = useMemo(() => {
    const path = location.pathname
    const businessActive =
      activeFirstMenu !== 'home' && activeFirstMenu !== 'favorites' && activeFirstMenu !== ''
    if (path === '/home' || path === '/') return businessActive ? '' : 'home'
    if (path === '/favorites') return businessActive ? '' : 'favorites'
    return activeKey
  }, [location.pathname, activeKey, activeFirstMenu])

  const sidebarUserInfo: SidebarUserInfo = useMemo(() => ({
    username: userInfo.username,
    nickname: userInfo.nickname,
    avatar: (userInfo as { avatar?: string }).avatar,
  }), [userInfo])

  /* ---------------- 域加载与切换 ---------------- */

  const getCurrentUserId = useCallback((): number => {
    try {
      const raw = localStorage.getItem('app:userInfo')
      if (raw) {
        const u = JSON.parse(raw)
        if (u && typeof u.id === 'number') return u.id
      }
    } catch { /* ignore */ }
    return 1
  }, [])

  const loadUserDomains = useCallback(async (): Promise<Domain[]> => {
    const userId = getCurrentUserId()
    const userDomains = await fetchUserDomains(userId)
    if (userDomains.length > 0) return formatDomainLabels(userDomains)
    return await fetchAllDomains()
  }, [fetchUserDomains, fetchAllDomains, getCurrentUserId])

  useEffect(() => {
    async function loadDomains() {
      const domainList = await loadUserDomains()
      setDomains(domainList)

      const savedDomainId = localStorage.getItem('currentDomainId')
      if (savedDomainId && domainList.some((d) => d.id === Number(savedDomainId))) {
        setCurrentDomainId(Number(savedDomainId))
      } else if (domainList.length > 0) {
        setCurrentDomainId(domainList[0].id)
        localStorage.setItem('currentDomainId', String(domainList[0].id))
      }
    }
    loadDomains()
  }, [loadUserDomains])

  // 域弹层打开时刷新列表（组件库 2.8.0 新增钩子）
  const handleDomainPopoverOpenChange = useCallback((open: boolean) => {
    if (open) {
      loadUserDomains().then(setDomains)
    }
  }, [loadUserDomains])

  const handleDomainChange = useCallback((domain: { id: number | string }) => {
    const appStore = useAppStore.getState()
    appStore.saveCurrentDomainState()
    setCurrentDomainId(Number(domain.id))
    localStorage.setItem('currentDomainId', String(domain.id))
    appStore.fetchMenus().then(() => {
      appStore.restoreDomainState(Number(domain.id))
      const restored = useAppStore.getState()
      if (restored.activeTabKey && restored.tabs.length > 0) {
        const activeTab = restored.tabs.find((t) => t.key === restored.activeTabKey)
        if (activeTab) {
          navigate(activeTab.path)
          return
        }
      }
      navigate('/home')
    })
  }, [navigate])

  /* ---------------- 菜单点击（统一收口一级/叶子） ---------------- */

  const handleMenuClick = useCallback((menu: SidebarMenuItem) => {
    const appStore = useAppStore.getState()
    if (menu.key === 'home') {
      appStore.selectFirstMenu('home')
      appStore.setActiveKey('')
      appStore.setExpandedKeys([])
      navigate('/home')
      return
    }
    if (menu.key === 'favorites') {
      appStore.selectFirstMenu('favorites')
      navigate('/favorites')
      return
    }
    const isFirstLevel = mappedSidebarBusinessMenus.some((m) => m.key === menu.key)
    if (isFirstLevel) {
      // 一级菜单：高亮 + 关闭叶子高亮；带 path 时跳转（页签由 location effect 反查补开）
      appStore.selectFirstMenu(menu.key)
      appStore.setActiveKey('')
      if (menu.path) navigate(menu.path)
      return
    }
    // 叶子：复刻旧 SecondSidebar.handleClick
    if (menu.path) {
      const result = appStore.navigateToPath(menu.path)
      // 兜底：菜单刚发布未同步到 secondMenusMap 时，保住叶子高亮
      if (!result && activeFirstMenu) {
        appStore.setActiveKey(menu.key)
      }
      appStore.openTab(menu.key, menu.label, menu.path)
      if (result?.secondMenu?.children?.length) {
        appStore.addExpandedKey(result.secondMenu.key)
      }
      navigate(menu.path)
    }
  }, [navigate, mappedSidebarBusinessMenus, activeFirstMenu])

  /* ---------------- 展开状态 ---------------- */

  const handleExpandedKeysChange = useCallback((keys: string[]) => {
    useAppStore.setState({ expandedKeys: keys })
  }, [])

  // 进入一级菜单时自动展开其所有父级分组（复刻旧 SecondSidebar 行为）。
  // menusLoaded 依赖：刷新直达业务页时 activeFirstMenu 由 localStorage 恢复、effect 挂载即
  // 触发，此时菜单未加载（secondMenusMap 为空）直接 return，加载完成后必须补跑，
  // 否则分组默认折叠、选中项所在分组不可见
  useEffect(() => {
    if (!menusLoaded) return
    if (!activeFirstMenu || activeFirstMenu === 'home' || activeFirstMenu === 'favorites') return
    const menus = useAppStore.getState().secondMenusMap[activeFirstMenu] || []
    if (menus.length === 0) return
    const parentKeys = menus.filter((m) => (m.children?.length ?? 0) > 0).map((m) => m.key)
    const current = useAppStore.getState().expandedKeys
    if (parentKeys.length > 0 && parentKeys.join(',') !== current.join(',')) {
      useAppStore.setState({ expandedKeys: parentKeys })
    }
  }, [activeFirstMenu, menusLoaded])

  // 二级栏 active 项滚动到可视区：组件库无 scrollIntoView 能力，分组全展开后超长菜单
  // （如工匠中心）的选中项可能位于折叠线以下不可见。block:'nearest' 仅在不可见时滚动，
  // 正常态不受打扰。
  // 仅同步调用一次不够：分组展开在组件库内部滞后一拍完成（CompanySidebar 在子组件
  // effect 里才把 expandedKeys prop 同步进内部状态，DOM 的 expanded class 晚于本 effect），
  // 实测滚动执行时列表零溢出（scrollHeight=clientHeight=883）、叶子可见、scrollIntoView
  // 合法不滚；展开真正完成后（scrollHeight=1222）没有任何依赖再变化触发补滚。
  // 因此同步调用覆盖常规点击路径（布局已就绪），MutationObserver 监听 class 变化、
  // 在分组真正展开的瞬间补定位（不依赖 rAF，后台标签页同样生效）
  useEffect(() => {
    if (!menusLoaded) return
    if (!activeFirstMenu || activeFirstMenu === 'home' || activeFirstMenu === 'favorites') return
    if (!activeKey) return
    const list = document.querySelector<HTMLElement>('.app-sidebar .company-sidebar-second .menu-list')
    if (!list) return
    const scrollToActive = () => {
      document
        .querySelector('.app-sidebar .menu-item.child.active, .app-sidebar .menu-item.single.active')
        ?.scrollIntoView({ block: 'nearest' })
    }
    scrollToActive()
    const mo = new MutationObserver(scrollToActive)
    mo.observe(list, { attributes: true, attributeFilter: ['class'], subtree: true })
    return () => mo.disconnect()
  }, [activeFirstMenu, activeKey, expandedKeys, menusLoaded])

  /* ---------------- location effect（复刻旧 SecondSidebar 路径反查） ---------------- */

  useEffect(() => {
    const path = location.pathname
    // 首页/收藏路由的高亮由 URL 唯一决定：校正 store 初始化时从 localStorage 恢复的残留
    // activeFirstMenu，否则残留业务菜单 key 会与 URL 高亮并存（首页与业务菜单同时选中 +
    // 二级栏残留）。组件库 demo 无持久化恢复层，故无此问题，属应用层职责。
    const urlOwnedKey =
      path === '/home' || path === '/' ? 'home' : path === '/favorites' ? 'favorites' : null
    if (urlOwnedKey) {
      if (useAppStore.getState().activeFirstMenu !== urlOwnedKey) {
        const appStore = useAppStore.getState()
        appStore.selectFirstMenu(urlOwnedKey)
        appStore.setActiveKey('')
        appStore.setExpandedKeys([])
        useAppStore.setState({ secondSidebarHovered: false })
      }
      return
    }
    if (!menusLoaded) return

    const appStore = useAppStore.getState()
    let result = appStore.navigateToPath(path)

    if (!result) {
      const lastSlashIndex = path.lastIndexOf('/')
      if (lastSlashIndex > 0) {
        const parentResult = appStore.navigateToPath(path.substring(0, lastSlashIndex))
        if (parentResult) result = parentResult
      }
    }

    // 动态详情页特例：/dynamic/detail/{pageKey}-detail/{id} → 选中对应列表页菜单
    if (!result && path.startsWith('/dynamic/detail/')) {
      const segments = path.split('/').filter(Boolean)
      if (segments.length >= 4) {
        const listPath = `/dynamic/${segments[2].replace(/-detail$/, '')}`
        const detailResult = appStore.navigateToPath(listPath)
        if (detailResult) result = detailResult
      }
    }

    // 审批详情页特例：/approval/instance-detail/{id}?from=todo|done|mine|cc → 选中来源列表页菜单。
    // 该路径匹配不到任何菜单，若不映射会落入下方 else 的 clearExpandedKeys()，二级栏分组全部收起
    if (!result && path.startsWith('/approval/instance-detail/')) {
      const from = new URLSearchParams(location.search).get('from')
      const fromListPath =
        from === 'todo' ? '/approval/todo'
        : from === 'done' ? '/approval/done'
        : from === 'mine' ? '/approval/mine'
        : from === 'cc' ? '/approval/cc'
        : null
      if (fromListPath) {
        result = appStore.navigateToPath(fromListPath)
      }
    }

    // 流程设计详情/编辑特例：/approval/admin/process/view|design/{id} 匹配不到菜单，
    // 映射回「流程定义」列表页菜单，避免落入下方 clearExpandedKeys() 收起二级栏分组
    if (!result && /^\/approval\/admin\/process\/(?:view|design)\/[^/]+$/.test(path)) {
      result = appStore.navigateToPath('/approval/admin/process')
    }

    if (result) {
      const menu = result.thirdMenu || result.secondMenu
      if (menu) {
        appStore.openTab(menu.key, menu.label, menu.path || menu.key)
      }
      // 直达叶子页时确保其父分组展开：navigateToPath 不维护 expandedKeys，
      // 缺这句则刷新/同域页签切换后选中项所在分组折叠、选中项不可见
      if (result.secondMenu?.children?.length) {
        appStore.addExpandedKey(result.secondMenu.key)
      }
    } else {
      appStore.clearExpandedKeys()
    }
  }, [location.pathname, menusLoaded])

  /* ---------------- 二级栏固定切换 ---------------- */

  // 恢复固定/悬浮真实切换（组件库悬浮模式下点击二级叶子 100ms 后收起面板是 flyout 设计，
  // 用户点底部按钮可随时切回固定态）。偏好持久化：localStorage 立即生效 + 后端按账号同步
  const handleSecondSidebarFixedChange = useCallback((fixed: boolean) => {
    useAppStore.setState({ secondSidebarFixed: fixed })
    localStorage.setItem('app:secondSidebarFixed', String(fixed))
    useAppStore.getState().saveSidebarPreference(fixed)
  }, [])

  /* ---------------- 收藏 ---------------- */

  const handleAddFavorite = useCallback((menu: SidebarMenuItem) => {
    useAppStore.getState().addFavorite(menu as never)
  }, [])

  const handleRemoveFavorite = useCallback((menuKey: string) => {
    useAppStore.getState().removeFavorite(menuKey)
  }, [])

  const handleFavoritesReorder = useCallback((items: SidebarFavoriteItem[]) => {
    useAppStore.getState().saveFavoritesOrder(items as never)
  }, [])

  /* ---------------- 自定义导航 ---------------- */

  // 存库用原始 icon 名（iconNode 是 React 节点，不能序列化）
  const handleCustomNavUpdate = useCallback((selected: SidebarMenuItem[]) => {
    const plain = selected.map((m) => ({
      key: m.key,
      label: m.label,
      icon: m.icon,
      path: m.path,
    }))
    useAppStore.setState({ customNavMenus: plain as never })
    const domainId = localStorage.getItem('currentDomainId') || '1'
    localStorage.setItem(`app:customNavMenus:${domainId}`, JSON.stringify(plain))
    useAppStore.getState().saveCustomNavMenus(plain as never)
  }, [])

  /* ---------------- 多账号切换 ---------------- */

  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => listAccounts())

  // 挂载时同步当前账号快照（token/权限可能在会话中被更新），保证面板数据最新
  useEffect(() => {
    upsertCurrentAccount()
    setSavedAccounts(listAccounts())
  }, [])

  const accountItems = useMemo<CompanyAccountItem[]>(
    () =>
      savedAccounts.map((a) => ({
        id: String(a.id),
        nickname: a.nickname || a.realName || a.username,
        username: a.username,
        avatar: a.avatar,
        current: String(a.id) === String(getCurrentAccountId()),
      })),
    [savedAccounts],
  )

  const handleSelectAccount = useCallback((account: CompanyAccountItem) => {
    if (account.current) return
    const target = listAccounts().find((a) => String(a.id) === String(account.id))
    if (!target) return
    if (isAccountExpired(target)) {
      CompanyMessage.warning('该账号登录已过期，请重新登录')
    }
    switchToAccount(target.id)
    // 整页跳转重置全部内存态；过期账号进入系统后首个请求 401 会兜底跳登录页
    window.location.assign('/home')
  }, [])

  const handleAddAccount = useCallback(() => {
    // 登录更多账号：整页跳登录页，当前登录态保留在快照列表，登录成功后作为新账号入列
    window.location.assign('/login')
  }, [])

  const handleRemoveAccount = useCallback((account: CompanyAccountItem) => {
    if (account.current) return
    removeAccount(account.id)
    setSavedAccounts(listAccounts())
  }, [])

  /* ---------------- 退出登录 ---------------- */

  const handleLogout = useCallback(() => {
    // 先移除当前账号快照（依赖 token/currentAccountId，需在清除登录态之前）
    removeCurrentAccount()
    localStorage.removeItem('token')
    localStorage.removeItem('token:expiresAt')
    localStorage.removeItem('app:userInfo')
    localStorage.removeItem('app:permissions')
    navigate('/login')
  }, [navigate])

  return (
    <CompanySidebar
      /* 2.9.0 wrapper 自带 width:100%（按独占父容器设计），在 MainLayout 的 flex 行里会把
         TabBar+内容区挤成 0 宽；与组件库 AdminLayoutTemplate 同款约束收缩为内容宽 */
      style={{ flex: '0 0 auto', width: 'auto' }}
      /* 挂载点标识：组件库把 className 合并到 wrapper（"company-sidebar-wrapper app-sidebar"），
         二级栏 active 项 scrollIntoView 的作用域选择器依赖它 */
      className="app-sidebar"
      domains={domains}
      currentDomainId={currentDomainId}
      onDomainChange={handleDomainChange}
      onDomainPopoverOpenChange={handleDomainPopoverOpenChange}
      userInfo={sidebarUserInfo}
      logo={logoImg}
      firstMenus={mappedFirstMenus}
      systemBottomMenus={mappedSystemBottomMenus}
      businessMenus={mappedSidebarBusinessMenus}
      customNavMenus={mappedCustomNavMenus}
      onCustomNavUpdate={handleCustomNavUpdate}
      favorites={mappedFavorites}
      onAddFavorite={handleAddFavorite}
      onRemoveFavorite={handleRemoveFavorite}
      onFavoritesReorder={handleFavoritesReorder}
      activeFirstMenu={activeFirstMenu}
      activeKey={displayActiveKey}
      onFirstMenuSelect={(key) => useAppStore.getState().selectFirstMenu(key)}
      onMenuClick={handleMenuClick}
      expandedKeys={expandedKeys}
      onExpandedKeysChange={handleExpandedKeysChange}
      secondSidebarFixed={secondSidebarFixed}
      onSecondSidebarFixedChange={handleSecondSidebarFixedChange}
      /* 兜底：业务菜单数不足 visibleMenuCount 的域里，追加的系统底部菜单会落入中部渲染
         切片与底部入口重复——按实际业务菜单数收紧切片上限（菜单未加载时保持默认值） */
      visibleMenuCount={
        mappedBusinessMenus.length > 0
          ? Math.min(VISIBLE_MENU_COUNT, mappedBusinessMenus.length)
          : VISIBLE_MENU_COUNT
      }
      emptyImage={nullSvg}
      bottomExtra={<NotifyBell />}
      accountSwitcher={
        <CompanyAccountSwitcher
          accounts={accountItems}
          onSelectAccount={handleSelectAccount}
          onAddAccount={handleAddAccount}
          onRemoveAccount={handleRemoveAccount}
        />
      }
      onLogout={handleLogout}
    />
  )
}
