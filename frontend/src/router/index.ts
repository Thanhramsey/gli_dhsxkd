import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth.store'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/menu-management',
      name: 'menu-management',
      component: () => import('../views/MenuManagementView.vue'),
      meta: { menuAdmin: true },
    },
    {
      path: '/report-groups',
      name: 'report-groups',
      component: () => import('../views/ReportConfigurationView.vue'),
      meta: { menuAdmin: true },
    },
    {
      path: '/reports',
      name: 'reports',
      component: () => import('../views/ReportConfigurationView.vue'),
      meta: { menuAdmin: true },
    },
    {
      path: '/system-status',
      name: 'system-status',
      component: () => import('../views/SystemStatusView.vue'),
    },
    {
      path: '/broadband',
      alias: ['/bang-rong', '/bcpt-bang-rong'],
      name: 'broadband',
      component: () => import('../views/BroadbandView.vue'),
    },
    {
      path: '/he-thong-dl-giao-ban',
      name: 'kpi-dashboard',
      component: () => import('../views/KpiDashboardView.vue'),
    },
    {
      path: '/dl-giao-ban-v2',
      name: 'kpi-dashboard-v2',
      component: () => import('../views/KpiDashboardV2View.vue'),
    },
    {
      path: '/bcpt-cntt',
      alias: ['/cntt'],
      name: 'bcpt-cntt',
      component: () => import('../views/CnttView.vue'),
    },
    {
      path: '/dhsxkd/tancong-phongthu',
      name: 'attack-defense',
      component: () => import('../views/AttackDefenseView.vue'),
    },
    {
      path: '/dhsxkd/cntt',
      name: 'business-cntt',
      component: () => import('../views/BusinessCnttView.vue'),
    },
    {
      path: '/dhsxkd/huu-tuyen',
      name: 'huu-tuyen',
      component: () => import('../views/HuuTuyenView.vue'),
    },
    {
      path: '/bsc',
      name: 'bsc',
      component: () => import('../views/BscView.vue'),
    },
    {
      path: '/daotao-tuyendung/dao-tao',
      name: 'hr-training',
      component: () => import('../views/HrTrainingView.vue'),
    },
    {
      path: '/daotao-tuyendung/tuyen-dung',
      name: 'hr-recruitment',
      component: () => import('../views/HrRecruitmentView.vue'),
    },
    {
      path: '/daotao-tuyendung/upload',
      name: 'hr-import',
      component: () => import('../views/HrImportView.vue'),
    },
    {
      path: '/bao-cao/:reportPath(.*)*',
      name: 'configured-report',
      component: () => import('../views/ConfiguredReportView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'module-placeholder',
      component: () => import('../views/ModulePlaceholderView.vue'),
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.restoreSession()

  if (to.meta.public) return auth.isAuthenticated ? { name: 'home' } : true
  if (!auth.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } }
  if (to.meta.menuAdmin && !auth.canManageMenus) return { name: 'home' }
  return true
})
