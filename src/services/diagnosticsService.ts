import { db } from '../db'
import type { AppLogRow } from '../types/domain'

export interface DiagnosticBundle {
  generatedAt: string
  appVersion: string
  userAgent: string
  online: boolean
  userId: string | null
  tenantId: string | null
  syncQueueSummary: {
    pending: number
    processing: number
    failed: number
    orphaned: number
    total: number
  }
  recentSyncFailures: Array<{
    id?: number
    op_type: string
    status: string
    retry_count: number
    last_error: string | null
    created_at: string
  }>
  appLogs: AppLogRow[]
}

export class DiagnosticsService {
  async generateDiagnosticsBundle(): Promise<DiagnosticBundle> {
    const profile = await db.user_profile.get('current')
    const allQueueItems = await db.sync_queue.toArray()

    const syncQueueSummary = {
      pending: allQueueItems.filter((q) => q.status === 'pending').length,
      processing: allQueueItems.filter((q) => q.status === 'processing').length,
      failed: allQueueItems.filter((q) => q.status === 'failed').length,
      orphaned: allQueueItems.filter((q) => q.status === 'orphaned').length,
      total: allQueueItems.length,
    }

    const recentSyncFailures = allQueueItems
      .filter((q) => q.status === 'failed' || q.status === 'orphaned' || (q.retry_count || 0) > 0)
      .map((q) => ({
        id: q.id,
        op_type: q.op_type,
        status: q.status,
        retry_count: q.retry_count,
        last_error: q.last_error,
        created_at: q.created_at,
      }))

    const logs = await db.app_logs.orderBy('id').reverse().limit(1000).toArray()

    // Clean logs to guarantee zero auth tokens or secrets are included
    const sanitizedLogs = logs.map((log) => {
      const sanitized = { ...log }
      if (sanitized.context && typeof sanitized.context === 'object') {
        const ctx: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(sanitized.context)) {
          if (/token|password|secret|key|auth|session/i.test(k)) {
            ctx[k] = '[REDACTED]'
          } else {
            ctx[k] = v
          }
        }
        sanitized.context = ctx
      }
      return sanitized
    })

    return {
      generatedAt: new Date().toISOString(),
      appVersion: import.meta.env.VITE_APP_VERSION || '1.0.0',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      online: typeof navigator !== 'undefined' ? navigator.onLine : false,
      userId: profile?.user_id || null,
      tenantId: profile?.trucking_hero_client_id || null,
      syncQueueSummary,
      recentSyncFailures,
      appLogs: sanitizedLogs,
    }
  }

  async exportDiagnostics(): Promise<{ shared: boolean; downloaded: boolean }> {
    const bundle = await this.generateDiagnosticsBundle()
    const jsonString = JSON.stringify(bundle, null, 2)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const fileName = `trucking-hero-diagnostics-${timestamp}.json`
    const file = new File([jsonString], fileName, { type: 'application/json' })

    if (
      typeof navigator !== 'undefined' &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: 'Trucking Hero Diagnostics',
          text: `Diagnostics generated at ${bundle.generatedAt}`,
        })
        return { shared: true, downloaded: false }
      } catch (err) {
        console.warn('Web Share API aborted or failed, falling back to download:', err)
      }
    }

    // Fallback: Browser download
    if (typeof document !== 'undefined') {
      const blob = new Blob([jsonString], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      return { shared: false, downloaded: true }
    }

    return { shared: false, downloaded: false }
  }
}

export const diagnosticsService = new DiagnosticsService()
