import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import 'antd/dist/reset.css'
import './assets/styles/global.scss'
import './assets/styles/dark-mode.scss'

/* ============================================================
 * 全局 fetch 包装：/api 同源请求自动携带 Authorization（V2.1 §10）
 * 后端 AuthInterceptor 已收紧为白名单外全量强制登录（无 token 401），
 * 历史代码中 141 处原生 fetch 零改动即可通过拦截器。
 * 已带 Authorization 的请求（axios / aiTransport / useUnreadCount）不重复注入。
 * ============================================================ */
const rawFetch = window.fetch.bind(window)
window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  try {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const isApiRequest = url.startsWith('/api') || url.startsWith(`${location.origin}/api`)
    if (!isApiRequest) return rawFetch(input, init)

    const token = localStorage.getItem('token')
    if (!token) return rawFetch(input, init)

    if (input instanceof Request && (init === undefined || init.headers === undefined)) {
      const headers = new Headers(input.headers)
      if (headers.has('Authorization')) return rawFetch(input, init)
      headers.set('Authorization', `Bearer ${token}`)
      return rawFetch(new Request(input.url, {
        method: input.method,
        headers,
        body: input.body,
        mode: input.mode,
        credentials: input.credentials,
        cache: input.cache,
        redirect: input.redirect,
        referrer: input.referrer,
        integrity: input.integrity,
      }))
    }

    const headers = new Headers(init?.headers || {})
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }
    return rawFetch(input, { ...init, headers })
  } catch {
    return rawFetch(input, init)
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
