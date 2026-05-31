export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { updateRecord, createRecords } = useAirtable()
    
    const body = await readBody(event)
    const { recordId, fields } = body

    if (!fields) {
        throw createError({
            statusCode: 400,
            statusMessage: 'Missing fields'
        })
    }

    try {
        if (recordId) {
            const response = await updateRecord('All driver expenses', recordId, fields)
            return { success: true, response }
        } else {
            const response = await createRecords('All driver expenses', [{ fields }])
            return { success: true, response: response.records[0] }
        }
    } catch (e: any) {
        console.error('Expense sync error:', e)
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to sync expense in Airtable'
        })
    }
})
