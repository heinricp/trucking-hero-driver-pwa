export const useAuth = (event: any) => {
  // In a real app, this would verify a JWT from the Authorization header.
  // For the MVP with mock JWTs, we extract the user ID from the 'mock-jwt-token-rec...' string.
  
  const authHeader = getHeader(event, 'Authorization')
  
  // Default fallback for development if header is missing
  if (!authHeader) {
    return { userId: 'recSampleUser' }
  }

  const token = authHeader.replace('Bearer ', '')
  
  if (token.startsWith('mock-jwt-token-')) {
    return { userId: token.replace('mock-jwt-token-', '') }
  }

  // Fallback
  return { userId: 'recSampleUser' }
}
