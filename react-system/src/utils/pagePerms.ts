import type { MenuItem } from '../types'

/**
 * 权限工具（V2.1 §10）：菜单 key 匹配 + 权限点判定纯函数。
 * 供 usePagePerms / RequireAuth / useActions 共用。
 */

/**
 * 在菜单树中递归查找 path 匹配的节点，返回菜单 key。
 * 找不到返回 undefined（如组件预览等不在菜单树中的隐藏页）。
 */
export function findMenuKeyByPath(menus: MenuItem[] | undefined, path: string): string | undefined {
  if (!menus || menus.length === 0) return undefined
  for (const m of menus) {
    if (m.path === path && m.key) return m.key
    const hit = findMenuKeyByPath(m.children, path)
    if (hit) return hit
  }
  return undefined
}

/**
 * 权限点判定（fail-open 策略）：
 * - permissions 为空 → 视为未加载，放行（避免误伤刷新瞬间/旧账号）
 * - 不含任何 page: 前缀 → 视为旧格式数据未迁移，放行
 * - 含 `*`（PLATFORM）→ 直通
 * - 否则严格匹配 code
 */
export function canPerm(permissions: string[] | undefined, code: string): boolean {
  if (!permissions || permissions.length === 0) return true
  if (permissions.includes('*')) return true
  if (!permissions.some((p) => p.startsWith('page:'))) return true
  return permissions.includes(code)
}
