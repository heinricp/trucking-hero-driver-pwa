export default defineEventHandler(async (event) => {
    // 1. Verify existing token and check active status
    const session = await useAuth(event)
    
    // 2. Sign a new 90-day token
    const { signToken } = useJwt()
    const newToken = await signToken(session.userId, session.clientId, session.clientName)

    return {
        token: newToken,
        timestamp: Date.now()
    }
})
