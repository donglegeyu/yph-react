import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useAppStore } from '../store/app'
import { canPerm, findMenuKeyByPath } from '../utils/pagePerms'

/**
 * 页面级权限 hook（V2.1 §10）：
 * - menuKey：当前路由对应的菜单 key（不在菜单树中的页面为 undefined）
 * - can(code)：任意权限点判定
 * - canAction(action)：api:{menuKey}:{action} 快捷判定（按钮显隐派生）
 * - pageAllowed：当前页面 PAGE 权限是否通过（路由守卫用）
 */
export function usePagePerms() {
  const location = useLocation()
  const permissions = useAppStore((s) => s.permissions)
  const allMenus = useAppStore((s) => s.allMenus)
  const businessMenus = useAppStore((s) => s.businessMenus)
  const firstMenus = useAppStore((s) => s.firstMenus)
  const systemBottomMenus = useAppStore((s) => s.systemBottomMenus)
  const secondMenusMap = useAppStore((s) => s.secondMenusMap)

  const menuKey = useMemo(() => {
    const path = location.pathname
    // 优先用全量菜单树匹配（V2.1 §10）：用户菜单树是「域陈列∩角色额度」过滤后的，
    // 页面不在用户菜单树 ≠ 不在系统中（如 craftsman 直接访问 /user-management）。
    // 全树匹配到才严格校验 page:{key}；全树也无 → 未注册页面 → 放行。
    const hit = findMenuKeyByPath(allMenus, path)
    if (hit) return hit
    const lists = [businessMenus, firstMenus, systemBottomMenus, ...Object.values(secondMenusMap)]
    for (const list of lists) {
      const h = findMenuKeyByPath(list, path)
      if (h) return h
    }
    return undefined
  }, [location.pathname, allMenus, businessMenus, firstMenus, systemBottomMenus, secondMenusMap])

  const can = (code: string) => canPerm(permissions, code)
  const canAction = (action: string) => (menuKey ? canPerm(permissions, `api:${menuKey}:${action}`) : true)
  const pageAllowed = menuKey ? canPerm(permissions, `page:${menuKey}`) : true

  return { menuKey, permissions, can, canAction, pageAllowed }
}
