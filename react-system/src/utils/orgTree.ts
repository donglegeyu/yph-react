/**
 * 组织树通用工具：公司身份标签映射与「部门继承公司身份」的展示解析。
 * org_level 仅持久化在公司节点上（部门落库为 null），
 * 部门展示身份标签时沿 parentId 向上继承最近的公司节点。
 */

/** 组织节点最小契约（兼容组织管理/账号管理等页面的记录类型） */
export interface OrgNodeLike {
  id: number
  parentId?: number
  nodeType?: string
  orgLevel?: string | null
  children?: OrgNodeLike[]
}

/** 公司身份标签样式映射（组织管理表格列 / 账号管理面包屑共用） */
export const ORG_LEVEL_TAG: Record<string, { color: 'processing' | 'warning' | 'success' | 'default'; label: string }> = {
  GROUP: { color: 'processing', label: '总部' },
  PRO: { color: 'warning', label: '专业公司' },
  PROVINCE: { color: 'success', label: '省公司' },
  SUB: { color: 'default', label: '分子公司' },
}

/** 嵌套组织树 → 扁平索引（id → 节点），供向上追溯所属公司 */
export function buildOrgNodeIndex(
  nodes: OrgNodeLike[],
  map: Map<number, OrgNodeLike> = new Map(),
): Map<number, OrgNodeLike> {
  nodes.forEach((n) => {
    map.set(n.id, n)
    if (n.children && n.children.length > 0) buildOrgNodeIndex(n.children, map)
  })
  return map
}

/** 节点生效身份：仅非公司（部门）节点继承——沿 parentId 向上取最近公司节点的 orgLevel；
 *  公司节点只显示自身身份，不向上继承；深度上限兜底脏数据防环 */
export function resolveOrgLevel(index: Map<number, OrgNodeLike>, id: number): string | null {
  const self = index.get(id)
  if (!self) return null
  if (self.nodeType === 'COMPANY') return self.orgLevel || null
  let cur: OrgNodeLike | undefined = self
  for (let depth = 0; cur && depth < 50; depth += 1) {
    cur = cur.parentId && cur.parentId !== 0 ? index.get(cur.parentId) : undefined
    if (!cur) return null
    if (cur.nodeType === 'COMPANY') return cur.orgLevel || null
  }
  return null
}
