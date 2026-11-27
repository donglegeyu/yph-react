import { useEffect, useState } from 'react'
import { fetchSysRoles, type SysRoleItem } from './api'

/** 一次性拉取主服务角色列表，multi 审批人来源下拉与节点摘要角色名解析共用；失败静默降级（摘要回退显示角色编码） */
export function useSysRoles() {
  const [roles, setRoles] = useState<SysRoleItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchSysRoles()
      .then((res) => {
        if (res.code === 200 && Array.isArray(res.data)) {
          setRoles(res.data)
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [])

  return { roles, loading }
}
