import { createContext, useContext, type ReactNode } from 'react';
import { useAuth as useClerkAuth, useUser, useClerk } from '@clerk/clerk-react';

export interface MockUser {
  id: string;
  email: string;
  user_metadata?: { username?: string };
}

export interface MockProfile {
  id: string;
  username: string;
  avatar_url?: string;
}

interface AuthContextType {
  user: MockUser | null;
  profile: MockProfile | null;
  loading: boolean;
  signInWithUsername: (_username: string, _password: string) => Promise<{ error: Error | null }>;
  signUpWithUsername: (_username: string, _password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  openSignIn: () => void;
  openSignUp: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const clerkAuth = useClerkAuth();
  const { user: clerkUser, isLoaded: userLoaded } = useUser();
  const { signOut: clerkSignOut, openSignIn, openSignUp } = useClerk();

  const loading = !clerkAuth.isLoaded || !userLoaded;
  const isSignedIn = clerkAuth.isSignedIn;

  const user: MockUser | null = clerkUser
    ? {
        id: clerkUser.id,
        email: clerkUser.primaryEmailAddress?.emailAddress ?? '',
        user_metadata: { username: clerkUser.username ?? clerkUser.firstName ?? '' },
      }
    : null;

  const profile: MockProfile | null = clerkUser
    ? {
        id: clerkUser.id,
        username: clerkUser.username ?? clerkUser.firstName ?? 'User',
        avatar_url: clerkUser.imageUrl ?? undefined,
      }
    : null;

  const signOut = async () => {
    await clerkSignOut({ redirectUrl: window.location.origin });
  };

  const refreshProfile = async () => {
    // Clerk manages profile state automatically
  };

  const signInWithUsername = async () => {
    openSignIn();
    return { error: null };
  };

  const signUpWithUsername = async () => {
    openSignUp();
    return { error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithUsername,
        signUpWithUsername,
        signOut,
        refreshProfile,
        openSignIn: () => openSignIn(),
        openSignUp: () => openSignUp(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
