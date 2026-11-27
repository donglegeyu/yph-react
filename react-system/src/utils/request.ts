import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'
import type { ApiResponse } from '@/types'
import { removeCurrentAccount } from '@/utils/accounts'

declare module 'axios' {
  interface AxiosRequestConfig {
    // 业务级 401（如登录密码错误）是否触发整页跳转登录页。
    // 默认 true：会话过期自动跳登录；登录接口需传 false 以便正常返回错误给页面处理。
    skipAuthRedirect?: boolean
  }
}

// 注意：API_ENDPOINTS 已包含完整的 /api 前缀（原生 fetch 与 axios 共用），
// 因此此处不再设置 baseURL，避免拼接出 /api/api/xxx 的重复路径。
const request = axios.create({
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// 请求拦截器
request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    // 当前域上下文（P2 数据权限域边界）：后端据此做数据归属域过滤
    const domainId = localStorage.getItem('currentDomainId')
    if (domainId) {
      config.headers['X-Domain-Id'] = domainId
    }
    return config
  },
  (error) => Promise.reject(error),
)

/** 清理当前账号登录态并跳转登录页（会话过期统一出口，避免散落的误导性报错 toast） */
function redirectToLogin() {
  // 当前账号 token 已失效：从多账号快照列表移除（其余账号保留），再清登录态
  removeCurrentAccount()
  localStorage.removeItem('token')
  localStorage.removeItem('token:expiresAt')
  localStorage.removeItem('app:permissions')
  // 带上当前路径，登录成功后原路返回；否则重登后固定落 /home，用户丢失原页面上下文。
  // 已在登录页时不带（该页唯一请求登录接口已 skipAuthRedirect，理论不触发，防御死循环）
  const currentPath = window.location.pathname + window.location.search
  const redirect = currentPath.startsWith('/login') ? '' : `?redirect=${encodeURIComponent(currentPath)}`
  window.location.href = `/login${redirect}`
}

// 响应拦截器
request.interceptors.response.use(
  (response: AxiosResponse<ApiResponse>) => {
    const res = response.data
    if (res.code === 401 && !response.config.skipAuthRedirect) {
      redirectToLogin()
      return Promise.reject(new Error(res.message || '未授权'))
    }
    return response
  },
  (error) => {
    // HTTP 401（approval-server 等独立服务直接返回 401 状态码，axios 走错误分支）：
    // 与业务级 401 同样清理登录态并跳登录页，否则页面只会弹出各接口的兜底报错
    if (error?.response?.status === 401 && !error.config?.skipAuthRedirect) {
      redirectToLogin()
      const data = error.response?.data as { message?: string } | undefined
      return Promise.reject(new Error(data?.message || '登录已过期'))
    }
    return Promise.reject(error)
  },
)

export async function get<T = unknown>(
  url: string,
  params?: Record<string, unknown>,
  config?: AxiosRequestConfig,
): Promise<ApiResponse<T>> {
  const res = await request.get<ApiResponse<T>>(url, { params, ...config })
  return res.data
}

export async function post<T = unknown>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<ApiResponse<T>> {
  const res = await request.post<ApiResponse<T>>(url, data, config)
  return res.data
}

export async function put<T = unknown>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<ApiResponse<T>> {
  const res = await request.put<ApiResponse<T>>(url, data, config)
  return res.data
}

export async function del<T = unknown>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<ApiResponse<T>> {
  const res = await request.delete<ApiResponse<T>>(url, config)
  return res.data
}

export default request
