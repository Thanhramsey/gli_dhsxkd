import axios from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? '/api' : 'https://api-dhsxkd.vnptgialai.vn'),
  timeout: 15_000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

let accessToken: string | null = null
let tokenVersion = 0
export function setAccessToken(token: string | null) { accessToken = token; tokenVersion += 1 }

http.interceptors.request.use(config => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`)
  return config
})

let restoring: Promise<string> | null = null
http.interceptors.response.use(response => response, async error => {
  const request = error.config
  if (error.response?.status !== 401 || !request || request.sessionRetried || ['/auth/login', '/auth/session', '/auth/logout'].includes(request.url)) throw error
  request.sessionRetried = true
  const version = tokenVersion
  restoring ??= axios.post(`${http.defaults.baseURL}/auth/session`, {}, { withCredentials: true, timeout: 15_000 })
    .then(response => {
      if (version !== tokenVersion) throw new axios.CanceledError('Phiên đăng nhập đã thay đổi')
      const token: string = response.data.data.accessToken
      setAccessToken(token)
      return token
    }).catch(cause => {
      if (cause.response?.status === 401) {
        setAccessToken(null)
        window.dispatchEvent(new Event('auth-expired'))
      }
      throw cause
    }).finally(() => { restoring = null })
  await restoring
  return http(request)
})
