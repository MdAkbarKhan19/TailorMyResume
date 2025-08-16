'use client'

import { AuthProvider } from '@/lib/auth-context';

// Providers component for app-wide state management
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      {children}
    </AuthProvider>
  );
}
