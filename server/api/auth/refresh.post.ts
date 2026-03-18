export default defineEventHandler(async (event) => {
    // 1. Verify existing token
    const session = await useAuth(event)
    
    // 2. Check Active user status in Airtable
    const { fetchTable } = useAirtable()
    const users: any = await fetchTable('Users', {
        filterByFormula: `RECORD_ID() = '${session.userId}'`,
        maxRecords: 1
    })

    if (!users.records || users.records.length === 0) {
        throw createError({
            statusCode: 403,
            statusMessage: 'User record not found'
        })
    }

    const user = users.records[0]
    if (user.fields['Active user status'] !== 'Active') {
        throw createError({
            statusCode: 403,
            statusMessage: 'Account is inactive'
        })
    }

    // 3. Sign a new 90-day token
    const { signToken } = useJwt()
    const newToken = await signToken(session.userId, session.clientId, session.clientName)

    return {
        token: newToken,
        timestamp: Date.now()
    }
})
