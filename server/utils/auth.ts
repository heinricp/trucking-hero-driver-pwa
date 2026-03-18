export const useAuth = async (event: any) => {
  const authHeader = getHeader(event, 'Authorization')
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized: Missing or invalid token'
    })
  }

  const token = authHeader.split(' ')[1]
  const { verifyToken } = useJwt()
  const payload = await verifyToken(token)

  if (!payload) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized: Token invalid or expired'
    })
  }

  // 2. Check Active user status in Airtable
  const { fetchTable } = useAirtable()
  const users: any = await fetchTable('Users', {
    filterByFormula: `RECORD_ID() = '${payload.userId}'`,
    maxRecords: 1,
    fields: ['Active user status']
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

  return { 
    userId: payload.userId,
    clientId: payload.clientId,
    clientName: payload.clientName
  }
}
