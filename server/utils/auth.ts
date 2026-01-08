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

  return { 
    userId: payload.userId,
    clientId: payload.clientId,
    clientName: payload.clientName
  }
}
