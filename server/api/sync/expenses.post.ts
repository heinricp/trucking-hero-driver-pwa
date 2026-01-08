export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { updateRecord } = useAirtable()
    
    const body = await readBody(event)
    const { recordId, fields } = body

    if (!recordId || !fields) {
        throw createError({
            statusCode: 400,
            statusMessage: 'Missing recordId or fields'
        })
    }

    try {
        const response = await updateRecord('All driver expenses', recordId, fields)
        return { success: true, response }
    } catch (e: any) {
        console.error('Expense update error:', e)
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to update expense in Airtable'
        })
    }
})
