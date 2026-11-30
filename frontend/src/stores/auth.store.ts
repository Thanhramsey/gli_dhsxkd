import { defineStore } from 'pinia'
import { authApi } from '../api/auth.api'
import { setAccessToken } from '../api/http'
import type { AuthUser, MenuItem } from '../types/auth'

const menuAdminCode = import.meta.env.VITE_MENU_ADMIN_CODE || 'MENU_MANAGEMENT'
const adminGroupIds = (import.meta.env.VITE_ADMIN_GROUP_IDS || '0').split(',').map((id: string) => id.trim())

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as AuthUser | null,
    menus: [] as MenuItem[],
    initialized: false,
    loading: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user),
    canManageMenus: (state) =>
      Boolean(
        state.user?.menuCodes.includes(menuAdminCode) ||
          state.user?.groupIds?.some((groupId) => adminGroupIds.includes(groupId)) ||
          state.menus.some((menu) => menu.path === '/menu-management'),
      ),
  },
  actions: {
    clearSession() {
      setAccessToken(null)
      this.user = null
      this.menus = []
      this.initialized = true
    },
    async login(account: string, password: string, remember: boolean) {
      this.loading = true
      try {
        const user = await authApi.login(account, password, remember)
        const menus = await authApi.myMenus()
        this.user = user
        this.menus = menus
        this.initialized = true
      } catch (cause) {
        this.clearSession()
        throw cause
      } finally {
        this.loading = false
      }
    },
    async restoreSession() {
      if (this.initialized) return
      try {
        this.user = await authApi.restoreSession()
        this.menus = await authApi.myMenus()
      } catch {
        this.clearSession()
      } finally {
        this.initialized = true
      }
    },
    async logout() {
      setAccessToken(null)
      try {
        await authApi.logout()
      } finally {
        this.clearSession()
      }
    },
  },
})
