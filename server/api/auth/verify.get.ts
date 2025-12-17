

export default defineEventHandler(async (event) => {
    const query = getQuery(event)
    const token = query.token as string

    if (!token) {
        throw createError({
            statusCode: 400,
            statusMessage: 'Token is required'
        })
    }

    const { fetchTable, updateRecord } = useAirtable()

    // 1. Find user by token (new base uses lowercase field name without underscores)
    const filterFormula = `{magicauthtoken} = '${token}'`

    const users: any = await fetchTable('Users', {
        filterByFormula: filterFormula,
        maxRecords: 1
    })

    if (!users.records || users.records.length === 0) {
        throw createError({
            statusCode: 401,
            statusMessage: 'Invalid token'
        })
    }

    const user = users.records[0]
    const userId = user.id
    const expiryStr = user.fields['magicauthexpiry']

    if (!expiryStr) {
        throw createError({
            statusCode: 401,
            statusMessage: 'Token invalid'
        })
    }

    const expiry = new Date(expiryStr)
    const now = new Date()

    // 2. Check Expiry
    if (now > expiry) {
        throw createError({
            statusCode: 401,
            statusMessage: 'Token expired'
        })
    }

    // 3. Clear Token
    await updateRecord('Users', userId, {
        'magicauthtoken': '',
        'magicauthexpiry': null
    })

    // 4. Return User Info (Mock JWT for MVP)
    // In a real app, we'd sign a JWT here.
    // We'll return a simple object that the frontend can store.
    return {
        token: 'mock-jwt-token-' + userId, // In real app, sign this
        user: {
            id: userId,
            name: user.fields['Name'],
            email: user.fields['Email']
        }
    }
})
