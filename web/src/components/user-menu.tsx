'use client';

import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';

export function UserMenu() {
  const { user, signOut } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="flex items-center gap-4">
      <span className="text-sm text-gray-600">
        Welcome, {user.email}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={signOut}
      >
        Sign Out
      </Button>
    </div>
  );
}
