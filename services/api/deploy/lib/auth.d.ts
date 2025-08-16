export interface CognitoJWTPayload {
    sub: string;
    email: string;
    'cognito:username': string;
    aud: string;
    exp: number;
    iat: number;
}
export declare const extractUserIdFromEvent: (event: any) => string;
export declare const extractUserEmailFromEvent: (event: any) => string;
export declare const hashUserId: (userId: string) => string;
