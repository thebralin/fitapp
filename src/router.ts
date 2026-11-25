import { createRouter, createWebHistory } from 'vue-router'
import { getProfile } from './db'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'today', component: () => import('./views/TodayView.vue') },
    { path: '/welcome', name: 'welcome', component: () => import('./views/WelcomeView.vue'), meta: { noTabs: true } },
    { path: '/profile', name: 'profile', component: () => import('./views/ProfileView.vue') },
    { path: '/plan', name: 'plan', component: () => import('./views/PlanView.vue') },
    { path: '/plan/new', name: 'plan-new', component: () => import('./views/PlanImportView.vue') },
    {
      path: '/workout/:week(\\d+)/:day(\\d+)',
      name: 'workout',
      component: () => import('./views/WorkoutView.vue'),
      props: (r) => ({ week: Number(r.params.week), day: Number(r.params.day) }),
      meta: { noTabs: true },
    },
    { path: '/history', name: 'history', component: () => import('./views/HistoryView.vue') },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  if (to.name === 'welcome' || to.name === 'profile') return true
  const profile = await getProfile()
  if (!profile) return { name: 'welcome' }
  return true
})
