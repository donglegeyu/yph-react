import { type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Result } from 'antd'
import { CompanyButton } from '@donglegeyu/company-ui'
import { usePagePerms } from '../hooks/usePagePerms'

interface RequireAuthProps {
  children: ReactNode
}

export default function RequireAuth({ children }: RequireAuthProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const token = localStorage.getItem('token')
  const { pageAllowed } = usePagePerms()

  if (!token) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }

  // PAGE 权限点路由守卫（V2.1 §10）：
  // 菜单树匹配到当前路由且权限数据已加载时严格校验（canPerm 内置 fail-open，未加载/旧数据放行）
  if (!pageAllowed) {
    return (
      <Result
        status="403"
        title="无权限访问"
        subTitle="当前账号没有访问此页面的权限，请联系管理员在角色管理中分配"
        extra={
          <CompanyButton type="primary" onClick={() => navigate('/home', { replace: true })}>
            返回首页
          </CompanyButton>
        }
      />
    )
  }

  return <>{children}</>
}
