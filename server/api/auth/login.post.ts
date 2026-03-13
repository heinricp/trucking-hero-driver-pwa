

export default defineEventHandler(async (event) => {
    const body = await readBody(event)
    const email = body.email

    if (!email) {
        throw createError({
            statusCode: 400,
            statusMessage: 'Email is required'
        })
    }

    const { fetchTable, updateRecord } = useAirtable()

    // 1. Search for user by email
    // Field ID for Email is fldpp1I4tUAA89udE, but we can search by field name "Email" usually, 
    // or use filterByFormula.
    // Schema says table "Users" (tbl2MDA33G68xV0vp) has field "Email" (fldpp1I4tUAA89udE).
    // When validating the email address, use ignore case
    const normalizedEmail = String(email).trim().toLowerCase()
    const filterFormula = `LOWER({Email}) = '${normalizedEmail}'`

    const users: any = await fetchTable('Users', {
        filterByFormula: filterFormula,
        maxRecords: 1
    })

    if (!users.records || users.records.length === 0) {
        // For security, we might want to return success even if not found, 
        // but requirements say: "If NOT Valid: A message is displayed to the user on the login page"
        // Wait, that's for verification. For login: "If found: BFF generates...". 
        // If not found, it doesn't explicitly say what to do, but usually we return error or generic success.
        // Requirement 3.3 says: "If found: BFF generates...". It doesn't say what happens if not found.
        // But later "If NOT Valid: A message is displayed...". That's for verification.
        // Let's return 404 if not found for now, or handle it in UI.
        throw createError({
            statusCode: 404,
            statusMessage: 'User not found'
        })
    }

    const user = users.records[0]
    const userId = user.id

    // Check Active user status
    if (user.fields['Active user status'] !== 'Active') {
        throw createError({
            statusCode: 403,
            statusMessage: 'Account is inactive'
        })
    }

    // 2. Generate Token
    const token = Math.floor(100000 + Math.random() * 900000).toString() // 6 digit code

    // 3. Calculate Expiry (Now + 8 hours)
    const expiry = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();

    // 4. Update User record
    // New base fields: magicauthtoken, magicauthexpiry
    await updateRecord('Users', userId, {
        'magicauthtoken': token,
        'magicauthexpiry': expiry
    })

    return { success: true }
})
