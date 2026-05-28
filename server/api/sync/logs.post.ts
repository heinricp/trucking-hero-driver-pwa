export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { createRecords } = useAirtable()
    
    const body = await readBody(event)
    const { logs } = body

    if (!Array.isArray(logs) || logs.length === 0) {
        return { success: true, count: 0 }
    }

    const levelMap: Record<string, string> = {
        'debug': 'Debug',
        'info': 'Info',
        'warn': 'Warning',
        'error': 'Error'
    }

    // Limit to 20 logs to avoid Airtable batch limit errors (requested 20, Airtable limit 10-50 depending on config)
    const batch = logs.slice(0, 20).map((log: any) => ({
        fields: {
            'Timestamp': new Date(log.ts).toISOString(),
            'User': [userId],
            'Level': levelMap[log.level] || 'Info',
            'Message': log.message,
            'Context/Data': log.context || ''
        }
    }))

    try {
        await createRecords('App Logs', batch)
        return { success: true, count: batch.length }
    } catch (e: any) {
        console.error('Log sync error:', e)
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to sync logs to Airtable'
        })
    }
})
