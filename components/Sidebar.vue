<template>
  <div>
    <!-- Hamburger Button -->
    <button 
      v-if="showSidebarButton"
      class="sidebar-toggle-btn"
      @click="isOpen = !isOpen"
      aria-label="Toggle Menu"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="4" y="5" width="16" height="2" rx="1" fill="currentColor"/>
        <rect x="4" y="11" width="16" height="2" rx="1" fill="currentColor"/>
        <rect x="4" y="17" width="16" height="2" rx="1" fill="currentColor"/>
      </svg>
    </button>

    <!-- Sidebar Overlay -->
    <div 
      v-if="isOpen" 
      class="sidebar-overlay"
      @click="isOpen = false"
    ></div>

    <!-- Sidebar Content -->
    <aside :class="['sidebar', { 'is-open': isOpen }]">
      <div class="sidebar-header">
        <h2>Menu</h2>
        <button class="close-btn" @click="isOpen = false" aria-label="Close Menu">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
      
      <nav class="sidebar-nav">
        <button 
          v-if="canInstall" 
          @click="installApp" 
          class="nav-item"
        >
          <span class="icon">📲</span>
          <span>Install App</span>
        </button>
        <div v-else class="nav-item disabled">
          <span class="icon">✅</span>
          <span>App Installed</span>
        </div>
      </nav>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const isOpen = ref(false)
const deferredPrompt = ref<any>(null)
const canInstall = ref(false)

// Don't show the sidebar button on login or verify pages
const showSidebarButton = computed(() => {
  const excludedPaths = ['/login', '/auth/verify']
  return !excludedPaths.includes(route.path)
})

onMounted(() => {
  // PWA Install Logic
  window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent the mini-infobar from appearing on mobile
    e.preventDefault()
    // Stash the event so it can be triggered later.
    deferredPrompt.value = e
    // Update UI notify the user they can install the PWA
    canInstall.value = true
  })

  window.addEventListener('appinstalled', () => {
    // Log install to analytics
    console.log('PWA was installed')
    canInstall.value = false
    deferredPrompt.value = null
  })

  // Check if already installed
  if (window.matchMedia('(display-mode: standalone)').matches) {
    canInstall.value = false
  } else {
    // In some browsers we might not get beforeinstallprompt if it's already possible to install
    // but usually we need that event.
  }
})

const installApp = async () => {
  if (!deferredPrompt.value) return
  
  // Show the install prompt
  deferredPrompt.value.prompt()
  
  // Wait for the user to respond to the prompt
  const { outcome } = await deferredPrompt.value.userChoice
  console.log(`User response to the install prompt: ${outcome}`)
  
  // We've used the prompt, and can't use it again, throw it away
  deferredPrompt.value = null
  canInstall.value = false
  isOpen.value = false
}
</script>

<style scoped>
.sidebar-toggle-btn {
  position: fixed;
  top: 1rem;
  left: 1rem;
  z-index: 40;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  color: #475569;
}

.sidebar-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.5);
  z-index: 100;
  transition: opacity 0.3s ease;
}

.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  width: 280px;
  height: 100vh;
  background: white;
  z-index: 101;
  transform: translateX(-100%);
  transition: transform 0.3s ease-in-out;
  box-shadow: 2px 0 10px rgba(0,0,0,0.1);
  display: flex;
  flex-direction: column;
}

.sidebar.is-open {
  transform: translateX(0);
}

.sidebar-header {
  padding: 1.5rem;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.sidebar-header h2 {
  margin: 0;
  font-size: 1.25rem;
  color: #1e293b;
}

.close-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: #64748b;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
}

.sidebar-nav {
  padding: 1rem;
  flex: 1;
}

.nav-item {
  width: 100%;
  display: flex;
  align-items: center;
  padding: 0.75rem 1rem;
  margin-bottom: 0.5rem;
  border: none;
  background: none;
  border-radius: 8px;
  color: #334155;
  font-size: 1rem;
  cursor: pointer;
  transition: background 0.2s;
  text-align: left;
}

.nav-item:hover:not(.disabled) {
  background: #f1f5f9;
}

.nav-item.disabled {
  cursor: default;
  color: #94a3b8;
}

.nav-item .icon {
  margin-right: 0.75rem;
  font-size: 1.25rem;
}
</style>
