// Simple auth utilities - API Gateway handles JWT validation
// These are helper functions for additional validation if needed

export interface CognitoJWTPayload {
  sub: string; // user ID
  email: string;
  'cognito:username': string;
  aud: string;
  exp: number;
  iat: number;
}

export const extractUserIdFromEvent = (event: any): string => {
  // API Gateway JWT authorizer puts claims in event.requestContext.authorizer.jwt.claims
  const claims = event.requestContext?.authorizer?.jwt?.claims;
  if (!claims?.sub) {
    throw new Error('No user ID found in JWT claims');
  }
  return claims.sub;
};

export const extractUserEmailFromEvent = (event: any): string => {
  const claims = event.requestContext?.authorizer?.jwt?.claims;
  if (!claims?.email) {
    throw new Error('No email found in JWT claims');
  }
  return claims.email;
};

export const hashUserId = (userId: string): string => {
  // Simple hash for logging (not cryptographically secure)
  // In production, use crypto.createHash('sha256')
  return userId.slice(0, 8) + '***';
};
