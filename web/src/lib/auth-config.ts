import { Amplify } from 'aws-amplify';

const authConfig = {
  Auth: {
    Cognito: {
      userPoolId: process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID!,
      userPoolClientId: process.env.NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID!,
      region: process.env.NEXT_PUBLIC_COGNITO_REGION!,
      signUpVerificationMethod: 'code' as const,
      loginWith: {
        email: true,
        phone: false,
        username: false,
      },
    },
  },
};

// Export configuration without automatically configuring
export { authConfig };

// Export a function to configure Amplify when needed
export function configureAmplify() {
  if (typeof window !== 'undefined') {
    Amplify.configure(authConfig);
  }
}
