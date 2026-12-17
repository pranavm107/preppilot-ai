import React, { useEffect, useRef, useState } from 'react';
import { useAuth, useUser } from '@clerk/clerk-react';
import { signInWithCustomToken, signOut } from 'firebase/auth';
import { auth } from '../config/firebase.config';
import { API_BASE_URL } from '../config/api';
import { syncUser } from '../services/userService';

interface AuthHandlerProps {
  children: React.ReactNode;
}

const AuthHandler: React.FC<AuthHandlerProps> = ({ children }) => {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);
  const hasCheckedRef = useRef<string | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn && auth.currentUser) {
      signOut(auth).catch((err) => {
        console.warn('Error signing out of Firebase Auth:', err);
      });
      hasCheckedRef.current = null;
      return;
    }

    const handleSync = async () => {
      if (!isLoaded || !isSignedIn || !user) return;
      if (hasCheckedRef.current === user.id) return;

      setIsProcessing(true);
      try {
        hasCheckedRef.current = user.id;

        // Bridge Clerk identity to Firebase Auth so strict Firestore security rules can verify request.auth.uid
        if (auth.currentUser?.uid !== user.id) {
          try {
            const clerkToken = await getToken();
            if (clerkToken) {
              const res = await fetch(`${API_BASE_URL}/api/auth/firebase-token`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${clerkToken}`,
                },
              });
              if (res.ok) {
                const data = (await res.json()) as { token?: string };
                if (data.token) {
                  await signInWithCustomToken(auth, data.token);
                }
              }
            }
          } catch (firebaseAuthError) {
            console.warn('Firebase custom token sign-in skipped:', firebaseAuthError);
          }
        }

        await Promise.race([
          syncUser(user),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      } catch (error) {
        console.error('Error syncing user to Firestore:', error);
        hasCheckedRef.current = null;
      } finally {
        setIsProcessing(false);
      }
    };

    handleSync();
  }, [isLoaded, isSignedIn, user, getToken]);

  if (!isLoaded || isProcessing) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-600 font-medium">Authenticating workspace...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default AuthHandler;
