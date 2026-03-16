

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

    // 1. Find user by token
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
    
    // 2. Check Active user status
    const status = user.fields['Active user status']
    if (status !== 'Active') {
        throw createError({
            statusCode: 403,
            statusMessage: 'Account is inactive'
        })
    }

    const expiryStr = user.fields['magicauthexpiry']
    if (!expiryStr) {
        throw createError({
            statusCode: 401,
            statusMessage: 'Token invalid'
        })
    }

    const expiry = new Date(expiryStr)
    const now = new Date()

    // 3. Check Expiry
    if (now > expiry) {
        throw createError({
            statusCode: 401,
            statusMessage: 'Token expired'
        })
    }

    // 4. Get Client Info
    // Trucking hero clients is a linked field, in JSON mode it returns an array of IDs
    const clientIds = user.fields['Trucking hero clients']
    const clientId = Array.isArray(clientIds) ? clientIds[0] : ''
    let clientName = ''

    if (clientId) {
        const clientResponse: any = await fetchTable('Trucking hero clients', {
            filterByFormula: `RECORD_ID() = '${clientId}'`,
            maxRecords: 1
        })
        if (clientResponse.records && clientResponse.records.length > 0) {
            clientName = clientResponse.records[0].fields['Client'] || ''
        }
    }

    // 5. Clear Token
    await updateRecord('Users', userId, {
        'magicauthtoken': '',
        'magicauthexpiry': null
    })

    // 6. Return User Info with Signed JWT
    const { signToken } = useJwt()
    const sessionToken = await signToken(userId, clientId, clientName)

    return {
        token: sessionToken,
        timestamp: Date.now(),
        user: {
            id: userId,
            username: user.fields['Username'],
            name: user.fields['Name'],
            email: user.fields['Email'],
            truckingHeroClientId: clientId,
            truckingHeroClientName: clientName
        }
    }
})
