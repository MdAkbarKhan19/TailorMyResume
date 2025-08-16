"use strict";
// Simple auth utilities - API Gateway handles JWT validation
// These are helper functions for additional validation if needed
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashUserId = exports.extractUserEmailFromEvent = exports.extractUserIdFromEvent = void 0;
const extractUserIdFromEvent = (event) => {
    // API Gateway JWT authorizer puts claims in event.requestContext.authorizer.jwt.claims
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    if (!claims?.sub) {
        throw new Error('No user ID found in JWT claims');
    }
    return claims.sub;
};
exports.extractUserIdFromEvent = extractUserIdFromEvent;
const extractUserEmailFromEvent = (event) => {
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    if (!claims?.email) {
        throw new Error('No email found in JWT claims');
    }
    return claims.email;
};
exports.extractUserEmailFromEvent = extractUserEmailFromEvent;
const hashUserId = (userId) => {
    // Simple hash for logging (not cryptographically secure)
    // In production, use crypto.createHash('sha256')
    return userId.slice(0, 8) + '***';
};
exports.hashUserId = hashUserId;
