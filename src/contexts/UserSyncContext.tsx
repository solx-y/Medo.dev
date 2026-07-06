import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useUser } from '@clerk/clerk-react';

interface SyncedUser {
  id: string;
  clerkId: string;
  email: string;
  fullName: string | null;
  credits: number;
  createdAt: string;
}

interface UserSyncContextType {
  syncedUser: SyncedUser | null;
  syncing: boolean;
  error: Error | null;
}

const UserSyncContext = createContext<UserSyncContextType | undefined>(undefined);

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';

async function syncUserWithApi(
  clerkId: string,
  email: string,
  fullName?: string | null,
  attempt = 0
): Promise<{ user: SyncedUser; created: boolean }> {
  const body = new URLSearchParams();
  body.append('clerkId', clerkId);
  body.append('email', email);
  if (fullName) body.append('fullName', fullName);

  try {
    const response = await fetch(`${API_BASE_URL}/api/users/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(data.error ?? `Sync failed with status ${response.status}`);
    }

    return response.json() as Promise<{ user: SyncedUser; created: boolean }>;
  } catch (err) {
    const MAX_RETRIES = 3;
    if (attempt < MAX_RETRIES) {
      const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
      await new Promise((resolve) => setTimeout(resolve, delay));
      return syncUserWithApi(clerkId, email, fullName, attempt + 1);
    }
    throw err;
  }
}

export function UserSyncProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const [syncedUser, setSyncedUser] = useState<SyncedUser | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const hasSynced = useRef(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user || hasSynced.current) return;

    const primaryEmail = user.primaryEmailAddress?.emailAddress;
    if (!primaryEmail) return;

    hasSynced.current = true;
    setSyncing(true);
    setError(null);

    syncUserWithApi(user.id, primaryEmail, user.fullName)
      .then((result) => {
        setSyncedUser(result.user);
      })
      .catch((err) => {
        setError(err instanceof Error ? err : new Error(String(err)));
        hasSynced.current = false;
      })
      .finally(() => {
        setSyncing(false);
      });
  }, [isLoaded, isSignedIn, user]);

  return (
    <UserSyncContext.Provider value={{ syncedUser, syncing, error }}>
      {children}
    </UserSyncContext.Provider>
  );
}

export function useUserSync() {
  const context = useContext(UserSyncContext);
  if (context === undefined) {
    throw new Error('useUserSync must be used within a UserSyncProvider');
  }
  return context;
}
