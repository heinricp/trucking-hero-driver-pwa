import { SignJWT, jwtVerify } from 'jose'

export const useJwt = () => {
  const config = useRuntimeConfig()
  const secret = new TextEncoder().encode(config.jwtSecret)

  const signToken = async (userId: string) => {
    return await new SignJWT({ userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('30d') // User requirement: long sessions for offline
      .sign(secret)
  }

  const verifyToken = async (token: string) => {
    try {
      const { payload } = await jwtVerify(token, secret)
      return payload as { userId: string }
    } catch (e) {
      return null
    }
  }

  return {
    signToken,
    verifyToken
  }
}
