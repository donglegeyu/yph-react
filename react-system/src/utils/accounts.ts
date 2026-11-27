/**
 * 多账号本地存储与切换（飞书式「切换账号」能力的前端支撑层）。
 *
 * 数据模型（localStorage）：
 * - app:savedAccounts     已登录账号快照数组（各账号独立 token / 用户信息 / 权限）
 * - app:currentAccountId  当前激活账号 id（String 化存储，与 savedAccounts 对齐）
 *
 * 职责边界：本模块只负责「存与切」，不做网络请求。
 * 接入点：登录成功（LoginView）、账号切换面板（AppSidebar）、登出（AppSidebar）、
 * 会话失效（request.ts 401）。
 */

export interface SavedAccount {
  id: number | string
  username: string
  nickname?: string
  realName?: string
  avatar?: string
  /** 该账号最近一次登录的 token（切换即恢复，无需重新走登录接口） */
  token: string
  expiresAt?: number
  permissions: string[]
  /** 快照最近一次写入时间戳（ms） */
  savedAt: number
}

const ACCOUNTS_KEY = 'app:savedAccounts'
const CURRENT_ID_KEY = 'app:currentAccountId'

/**
 * 切换账号/重新登录时需要清理的「会话级」缓存集合。
 * 页签、收藏、菜单高亮、自定义导航、域状态快照均按账号隔离，
 * 换账号必须清空，由新账号会话重新拉取。
 */
const SESSION_KEYS = [
  'app:tabs',
  'app:activeTabKey',
  'app:activeFirstMenu',
  'app:favorites',
  'app:customNavMenus',
  'app:secondSidebarFixed',
  'currentDomainId',
] as const

/** 域维度缓存前缀（app:domainState:{id} / app:customNavMenus:{id}） */
const SESSION_KEY_PREFIXES = ['app:domainState:', 'app:customNavMenus:'] as const

function readAccounts(): SavedAccount[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAccounts(accounts: SavedAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

function sameId(a: number | string | null | undefined, b: number | string | null | undefined): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return false
  return String(a) === String(b)
}

/** 全部已保存账号（按保存时间倒序，当前账号通常在首位） */
export function listAccounts(): SavedAccount[] {
  return readAccounts()
}

/** 当前激活账号 id（未记录过时返回 null） */
export function getCurrentAccountId(): string | null {
  return localStorage.getItem(CURRENT_ID_KEY)
}

/** 账号 token 是否已过期（expiresAt 为后端下发的过期时间戳） */
export function isAccountExpired(account: SavedAccount): boolean {
  return (
    typeof account.expiresAt === 'number' &&
    Number.isFinite(account.expiresAt) &&
    account.expiresAt > 0 &&
    account.expiresAt <= Date.now()
  )
}

/**
 * 把当前登录态（token / userInfo / permissions）写入账号快照列表，
 * 并标记为当前账号。登录成功后调用；同账号重复调用为更新而非新增。
 */
export function upsertCurrentAccount(): void {
  const token = localStorage.getItem('token')
  const userInfoRaw = localStorage.getItem('app:userInfo')
  if (!token || !userInfoRaw) return

  let userInfo: {
    id?: number | string
    username?: string
    nickname?: string
    realName?: string
    avatar?: string
  }
  try {
    userInfo = JSON.parse(userInfoRaw)
  } catch {
    return
  }
  if (userInfo.id === undefined || userInfo.id === null) return

  let permissions: string[] = []
  try {
    const parsed = JSON.parse(localStorage.getItem('app:permissions') || '[]')
    if (Array.isArray(parsed)) permissions = parsed
  } catch {
    permissions = []
  }

  const expiresRaw = localStorage.getItem('token:expiresAt')
  const expiresAt = expiresRaw !== null ? Number(expiresRaw) : NaN

  const account: SavedAccount = {
    id: userInfo.id,
    username: userInfo.username || '',
    nickname: userInfo.nickname,
    realName: userInfo.realName,
    avatar: userInfo.avatar,
    token,
    expiresAt: Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : undefined,
    permissions,
    savedAt: Date.now(),
  }

  const rest = readAccounts().filter((a) => !sameId(a.id, account.id))
  writeAccounts([account, ...rest])
  localStorage.setItem(CURRENT_ID_KEY, String(account.id))
}

/** 清空会话级缓存（页签/收藏/菜单/域状态/侧栏偏好），不动登录态与账号快照 */
export function clearSessionCaches(): void {
  const keys: string[] = [...SESSION_KEYS]
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && SESSION_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      keys.push(key)
    }
  }
  keys.forEach((key) => localStorage.removeItem(key))
}

/**
 * 切换到指定账号：先保存当前账号快照 → 清会话缓存 → 恢复目标账号登录态。
 * 成功后由调用方执行整页跳转（window.location.assign）重置全部内存态。
 */
export function switchToAccount(accountId: number | string): boolean {
  const target = readAccounts().find((a) => sameId(a.id, accountId))
  if (!target) return false

  upsertCurrentAccount()
  clearSessionCaches()

  localStorage.setItem('token', target.token)
  if (target.expiresAt) {
    localStorage.setItem('token:expiresAt', String(target.expiresAt))
  } else {
    localStorage.removeItem('token:expiresAt')
  }
  localStorage.setItem(
    'app:userInfo',
    JSON.stringify({
      id: target.id,
      username: target.username,
      nickname: target.nickname,
      realName: target.realName,
      avatar: target.avatar,
    }),
  )
  localStorage.setItem('app:permissions', JSON.stringify(target.permissions ?? []))
  localStorage.setItem(CURRENT_ID_KEY, String(target.id))
  return true
}

/** 移除指定账号快照（若是当前账号则一并清除当前标记） */
export function removeAccount(accountId: number | string): void {
  writeAccounts(readAccounts().filter((a) => !sameId(a.id, accountId)))
  if (sameId(getCurrentAccountId(), accountId)) {
    localStorage.removeItem(CURRENT_ID_KEY)
  }
}

/** 登出 / 会话失效时移除当前账号快照，其余账号保留 */
export function removeCurrentAccount(): void {
  const currentId = getCurrentAccountId()
  if (currentId !== null) {
    removeAccount(currentId)
    return
  }
  // 兜底：无当前账号标记时按 token 匹配移除（升级前登录的存量会话）
  const token = localStorage.getItem('token')
  if (token) {
    writeAccounts(readAccounts().filter((a) => a.token !== token))
  }
}
