export default defineNuxtRouteMiddleware((to) => {
  // Run only on client; rely on local state (offline-first)
  if (process.server) return

  const token = localStorage.getItem('hero_token')
  const isLogin = to.path === '/login'
  const isVerify = to.path.startsWith('/auth/verify')

  if (!token && !isLogin && !isVerify) {
    return navigateTo('/login')
  }

  if (token && isLogin) {
    return navigateTo('/')
  }

  // Trigger opportunistic sync on navigation if not a login/verify route
  if (token && !isLogin && !isVerify) {
    const { checkAndTriggerSync } = useSync()
    checkAndTriggerSync()
  }
})
