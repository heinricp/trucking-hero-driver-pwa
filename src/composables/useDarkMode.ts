import { ref, watchEffect } from 'vue'

const isDark = ref(false)

if (typeof window !== 'undefined') {
  const saved = localStorage.getItem('hero-theme')
  if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    isDark.value = true
  }

  watchEffect(() => {
    if (isDark.value) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('hero-theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('hero-theme', 'light')
    }
  })
}

export function useDarkMode() {
  function toggleDarkMode() {
    isDark.value = !isDark.value
  }

  return {
    isDark,
    toggleDarkMode,
  }
}
