/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback } from 'react'

export interface Domain {
  id: number
  domainKey: string
  domainName: string
  description: string
  isDefault: number
  status: number
  createTime: string
  updateTime: string
  deleted: number
  /** P3 临时授权：门禁卡到期时间（仅按用户查询域时返回，永久授权为空） */
  expireAt?: string | null
}

export interface SysUser {
  id: number
  username: string
  password?: string
  nickname: string
  status: number
  createTime: string
  updateTime: string
  deleted: number
}

export function useDomains() {

  const fetchAllDomains = useCallback(async (): Promise<Domain[]> => {
    try {
      const res = await fetch('/api/sys/domains/all')
      const json = await res.json()
      if (json.code === 200) return json.data || []
      return []
    } catch {
      return []
    }
  }, [])

  const getDomain = useCallback(async (id: number): Promise<Domain | null> => {
    try {
      const res = await fetch(`/api/sys/domains/${id}`)
      const json = await res.json()
      if (json.code === 200) return json.data
      return null
    } catch {
      return null
    }
  }, [])

  const createDomain = useCallback(async (data: Partial<Domain>): Promise<boolean> => {
    try {
      const res = await fetch('/api/sys/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const updateDomain = useCallback(async (id: number, data: Partial<Domain>): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/domains/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const updateDomainStatus = useCallback(async (id: number, status: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/domains/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const deleteDomain = useCallback(async (id: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/domains/${id}`, { method: 'DELETE' })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  return {
    fetchAllDomains,
    getDomain,
    createDomain,
    updateDomain,
    updateDomainStatus,
    deleteDomain,
  }
}

/** P3 临时授权：临时域名称后追加「剩 N 天」（CompanySidebar 域切换器仅渲染 domainName） */
export function formatDomainLabels(list: Domain[]): Domain[] {
  const now = Date.now()
  return list.map((d) => {
    if (!d.expireAt) return d
    const days = Math.max(1, Math.ceil((new Date(d.expireAt).getTime() - now) / 86_400_000))
    return { ...d, domainName: `${d.domainName}（剩 ${days} 天）` }
  })
}

export function useSysUsers() {

  const fetchUserDomains = useCallback(async (userId: number): Promise<Domain[]> => {
    try {
      const res = await fetch(`/api/sys/users/${userId}/domains`)
      const json = await res.json()
      if (json.code === 200) return json.data || []
      return []
    } catch {
      return []
    }
  }, [])

  const assignDomains = useCallback(async (userId: number, domainIds: number[], expireDays?: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/users/${userId}/domains`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expireDays !== undefined ? { domainIds, expireDays } : { domainIds }),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const updateUserStatus = useCallback(async (id: number, status: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/users/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const resetPassword = useCallback(async (id: number): Promise<string | null> => {
    try {
      const res = await fetch(`/api/sys/users/${id}/reset-password`, {
        method: 'PUT',
      })
      const json = await res.json()
      if (json.code === 200) return json.data as string
      return null
    } catch {
      return null
    }
  }, [])

  const createUser = useCallback(async (data: Partial<SysUser>): Promise<number | null> => {
    try {
      const res = await fetch('/api/sys/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      if (json.code === 200 && json.data) return json.data
      return null
    } catch {
      return null
    }
  }, [])

  const updateUser = useCallback(async (id: number, data: Partial<SysUser>): Promise<boolean> => {
    try {
      const res = await fetch(`/api/sys/users/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      return json.code === 200
    } catch {
      return false
    }
  }, [])

  const getUserById = useCallback(async (id: number): Promise<SysUser | null> => {
    try {
      const res = await fetch(`/api/sys/users/${id}`)
      const json = await res.json()
      if (json.code === 200) return json.data
      return null
    } catch {
      return null
    }
  }, [])

  const getUserPermissions = useCallback(async (userId: number): Promise<any> => {
    try {
      const res = await fetch(`/api/sys/users/${userId}/permissions`)
      const json = await res.json()
      if (json.code === 200) return json.data
      return null
    } catch {
      return null
    }
  }, [])

  const getDomainUsers = useCallback(async (domainId: number): Promise<SysUser[]> => {
    try {
      const res = await fetch(`/api/sys/domains/${domainId}/users`)
      const json = await res.json()
      if (json.code === 200) return json.data?.users || []
      return []
    } catch {
      return []
    }
  }, [])

  return {
    fetchUserDomains,
    assignDomains,
    updateUserStatus,
    resetPassword,
    createUser,
    updateUser,
    getUserById,
    getUserPermissions,
    getDomainUsers,
  }
}
